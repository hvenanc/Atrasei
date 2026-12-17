import { userError } from "./errors.mjs";
import { useEffect, useState } from "react";
import {
  type User,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  sendPasswordResetEmail,
} from "firebase/auth";
import {
  collection,
  collectionGroup,
  getDoc,
  doc,
  onSnapshot,
  query,
  where,
  getDocs, getCountFromServer, limit, orderBy, documentId, startAfter, endAt, type QueryConstraint, type QueryDocumentSnapshot,
} from "firebase/firestore";
import { firestoreAction, normalize } from "./firestore-actions.mjs";
import { validPassword, passwordRequirements } from "./password-policy.mjs";
import { changeParticipant, inviteExpiry } from "./participant-actions.mjs";
import { auth, db, configured } from "./firebase";
import { demoAction, demoProfile, loadDemo } from "./demo";
import type { Profile, Data, Audit } from "./types";
export { friendly } from "./errors.mjs";
import { friendly } from "./errors.mjs";
export function useSchool(periodStart: string, periodEnd: string, page: string, selectedClass: string, attendanceDate: string, attendanceReport: boolean) {
  const [demo, setDemo] = useState(false),
    [profile, setProfile] = useState<Profile | null>(null),
    [loading, setLoading] = useState(configured),
    [error, setError] = useState(""),
    [pendingAccess, setPendingAccess] = useState(false);
  const [data, setData] = useState<Data>({
    classes: [],
    students: [],
    exits: [],
    arrivals: [],
    departures: [],
    attendanceSessions: [],
    attendanceRecords: [],
  });
  const [schools, setSchools] = useState<Profile[]>([]);
  const [teachers, setTeachers] = useState<Profile[]>([]);
  const [schoolName, setSchoolName] = useState("Minha escola");
  const [needsSchool, setNeedsSchool] = useState(false);
  const [ownerId, setOwnerId] = useState("");
  const [invites, setInvites] = useState<any[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<{ id: string; schoolName: string; schoolId: string; expiresAt: number }[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [verified, setVerified] = useState(false);
  const [inboxUser, setInboxUser] = useState<User | null>(null);
  const [inboxError, setInboxError] = useState("");
  useEffect(() => {
    if (demo || !inboxUser || verified) return;
    let active = true;
    const refresh = async () => {
      try {
        await inboxUser.reload();
        if (!inboxUser.emailVerified || !active) return;
        await inboxUser.getIdToken(true);
        if (active) setVerified(true);
      } catch {
        // The manual verification button also works after connectivity returns.
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [demo, inboxUser, verified]);
  useEffect(() => {
    setIncomingInvites([]);
    setInboxError("");
    if (demo || !db || !verified || !inboxUser?.email) {
      setLoadingInvites(false);
      return;
    }
    let active = true;
    let expiryTimer: number | undefined;
    setLoadingInvites(true);
    const inbox = query(collection(db, "schoolInvites"), where("email", "==", inboxUser.email.toLowerCase()), where("status", "==", "pending"));
    const stop = onSnapshot(inbox, snap => {
      const rows = snap.docs.map(d => ({ id: d.id, schoolId: String(d.data().schoolId), schoolName: String(d.data().schoolName), expiresAt: inviteExpiry(d.data({ serverTimestamps: "estimate" })) }));
      const refresh = () => {
        if (!active) return;
        window.clearTimeout(expiryTimer);
        const pending = rows.filter(row => row.expiresAt > Date.now());
        setIncomingInvites(pending);
        if (pending.length) expiryTimer = window.setTimeout(refresh, Math.min(...pending.map(row => row.expiresAt)) - Date.now());
      };
      refresh();
      if (active) setLoadingInvites(false);
    }, e => {
      if (active) {
        setInboxError("Não foi possível carregar os convites. " + friendly(e));
        setLoadingInvites(false);
      }
    });
    return () => { active = false; stop(); window.clearTimeout(expiryTimer); };
  }, [demo, inboxUser, verified]);
  useEffect(() => {
    if (demo) {
      setProfile(demoProfile);
      setPendingAccess(false);
      setNeedsSchool(false);
      setLoading(false);
      const refresh = () => setData(loadDemo());
      refresh();
      window.addEventListener("demo-change", refresh);
      window.addEventListener("storage", refresh);
      return () => {
        window.removeEventListener("demo-change", refresh);
        window.removeEventListener("storage", refresh);
      };
    }
    if (!auth || !db) return;
    let stopProfile = () => {};

    const stop = onAuthStateChanged(auth, (user) => {
      setSchools([]);
      setInboxUser(user);
      setIncomingInvites([]);
      setLoadingInvites(false);
      stopProfile();
      setVerified(user?.emailVerified ?? false);
      setProfile(null);
      setData({
        classes: [],
        students: [],
        exits: [],
        arrivals: [],
        departures: [],
        attendanceSessions: [],
        attendanceRecords: [],
      });
      setPendingAccess(false);
      setNeedsSchool(false);
      if (!user) {
        setLoading(false);
        return;
      }
      if (!user.providerData.some(provider => provider.providerId === "password")) {
        setError("Entre com e-mail e senha. Use a recuperação de senha para recuperar seu acesso.");
        void signOut(auth!);
        setLoading(false);
        return;
      }
      setLoading(true);
      let primary: Profile | null | undefined;
      let additional: Profile[] | undefined;
      let alive = true;
      let currentSchool: string | undefined;
      const key = "active-school:" + user.uid;
      const sync = () => {
        if (!alive || primary === undefined || additional === undefined) return;
        const options = [...(primary?.active ? [primary] : []), ...additional.filter(p => p.active)];
        const selected = options.find(p => p.schoolId === sessionStorage.getItem(key)) ?? options[0];
        if (currentSchool && currentSchool !== selected?.schoolId) {
          if (selected) sessionStorage.setItem(key, selected.schoolId);
          else sessionStorage.removeItem(key);
          window.location.reload();
          return;
        }
        currentSchool = selected?.schoolId;
        setSchools(options);
        setProfile(selected ?? null);
        setPendingAccess(!selected);
        setNeedsSchool(!primary);
        setLoading(false);
      };
      const failed = (e: unknown) => { if (alive) { setError(friendly(e)); setLoading(false); } };
      const stopPrimary = onSnapshot(doc(db!, "users", user.uid), snap => {
        primary = snap.exists() ? { ...snap.data(), id: user.uid } as Profile : null;
        sync();
        if (primary?.active) {
          const record = primary;
          void getDoc(doc(db!, "schools", record.schoolId)).then(school => {
            if (alive && primary === record) {
              primary = { ...record, schoolName: school.data()?.name };
              sync();
            }
          }).catch(failed);
        }
      }, failed);
      let stopAccepted = () => {};
      const memberListeners = new Map<string, () => void>();
      const stopAdditional = onSnapshot(query(collectionGroup(db!, "schoolMemberships"), where("uid", "==", user.uid)), snap => {
        additional = snap.docs.map(row => ({ ...row.data(), id: user.uid, additional: true }) as Profile);
        sync();
      }, e => {
        if (!alive) return;
        if (e.code !== "failed-precondition" || !user.emailVerified || !user.email) {
          additional = [];
          sync();
          failed(e);
          return;
        }
        // While the collection-group index is unavailable, discover schools from
        // accepted invites. The membership document still controls access.
        const members = new Map<string, Profile | null>();
        const accepted = query(collection(db!, "schoolInvites"), where("email", "==", user.email.toLowerCase()));
        const publish = () => {
          if ([...memberListeners.keys()].some(id => !members.has(id))) return;
          additional = [...members.values()].filter((p): p is Profile => p !== null);
          sync();
        };
        stopAccepted = onSnapshot(accepted, snap => {
          for (const row of snap.docs) {
            const invite = row.data();
            if (invite.acceptedBy !== user.uid || invite.status !== "accepted" || memberListeners.has(invite.schoolId)) continue;
            const schoolId = invite.schoolId;
            const ref = doc(db!, "schools", schoolId, "schoolMemberships", user.uid);
            memberListeners.set(schoolId, onSnapshot(ref, member => {
              members.set(schoolId, member.exists() ? { ...member.data(), id: user.uid, additional: true } as Profile : null);
              publish();
            }, err => { members.set(schoolId, null); publish(); failed(err); }));
          }
          publish();
        }, err => { additional = []; sync(); failed(err); });
      });
      stopProfile = () => {
        alive = false;
        stopPrimary();
        stopAdditional();
        stopAccepted();
        memberListeners.forEach(stop => stop());
      };
    });
    return () => {
      stop();
      stopProfile();
    };
  }, [demo]);
  useEffect(() => {
    if (!profile || demo || !db) return;
    const path = `schools/${profile.schoolId}`;
    const stop = onSnapshot(
      profile.role === "admin"
        ? collection(db, `${path}/classes`)
        : query(
            collection(db, `${path}/classes`),
            where("teacherIds", "array-contains", profile.id),
          ),
      (snap) => {
        setData((d) => ({
          ...d,
          classes: snap.docs.map(
            (s) => ({ id: s.id, ...normalize(s.data()) }) as any,
          ),
        }));
      },
      (e) => setError(friendly(e)),
    );
    const stopSchool = onSnapshot(
      doc(db, path),
      (snap) => { setSchoolName(snap.data()?.name || "Minha escola"); setOwnerId(snap.data()?.ownerId || ""); },
      (e) => setError(friendly(e)),
    );
    const teams: Profile[][] = [[], []];
    const stopTeams = profile.role === "admin" ? [
      query(collection(db, "users"), where("schoolId", "==", profile.schoolId)),
      collection(db, path, "schoolMemberships"),
    ].map((source, index) => onSnapshot(source, snap => {
      teams[index] = snap.docs.map(row => ({ ...row.data(), id: row.id, additional: index === 1 }) as Profile);
      setTeachers(teams.flat());
    }, e => setError(friendly(e)))) : [];
    return () => {
      stop();
      stopTeams.forEach(stop => stop());
      stopSchool();
    };
  }, [profile, demo]);
  useEffect(() => {
    setInvites([]);
    if (!db || !profile || profile.id !== ownerId || demo) return;
    return onSnapshot(query(collection(db, "schoolInvites"), where("schoolId", "==", profile.schoolId)), snap => setInvites(snap.docs.map(d => ({ id: d.id, ...d.data(), expiresAt: inviteExpiry(d.data({ serverTimestamps: "estimate" })) }))), e => setError(friendly(e)));
  }, [profile, ownerId, demo]);
  const participantAction = async (action: string, payload: Record<string, unknown>) => {
    if (demo) throw userError("Convites estão disponíveis após entrar em uma escola real.");
    if (!db || !auth?.currentUser) throw userError("Entre para continuar.");
    if (action === "inviteMember" && invites.some(i => i.email === String(payload.email).trim().toLowerCase() && i.status === "pending" && i.expiresAt > Date.now())) throw userError("Já existe um convite pendente para este e-mail.");
    return changeParticipant(db, auth.currentUser, profile?.schoolId, schoolName, action, payload);
  };
  const classIds = data.classes
    .map((c) => c.id)
    .sort()
    .join(",");
  const [pageCount, setPageCount] = useState(1);
  const [moreMovements, setMoreMovements] = useState(false);
  const [movementsLoading, setMovementsLoading] = useState(false);
  useEffect(() => setPageCount(1), [profile, periodStart, periodEnd, attendanceReport]);
  useEffect(() => {
    if (!profile || demo || !db) return;
    const stops: (() => void)[] = [];
    let disposed = false;
    const pending = new Set<string>();
    const more = new Set<string>();
    setMoreMovements(false);
    const classes = profile.role === "admin" ? [""] : classIds.split(",").filter(Boolean);
    for (const kind of (attendanceReport ? ["attendanceRecords"] as const : ["arrivals", "departures"] as const)) {
      const groups = new Map<string, any[]>();
      setData(d => ({ ...d, [kind]: [] }));
      for (const cid of classes) {
        const key = kind + "/" + cid;
        pending.add(key);
        const constraints: QueryConstraint[] = cid ? [where("classId", "==", cid)] : [];
        if (periodStart) constraints.push(where("date", ">=", periodStart));
        if (periodEnd) constraints.push(where("date", "<=", periodEnd));
        constraints.push(orderBy("date", "desc"));
        const base = collection(db, "schools", profile.schoolId, kind);
        // Keep the loaded window live as new arrivals move across page boundaries.
        stops.push(onSnapshot(query(base, ...constraints, limit(pageCount * 100 + 1)), snap => {
          if (disposed) return;
          if (snap.size > pageCount * 100) more.add(key); else more.delete(key);
          groups.set(cid, snap.docs.slice(0, pageCount * 100).map(row => ({
            ...normalize(row.data()), id: row.id, reason: row.data().reason ?? row.data().lesson ?? "",
          })));
          setData(d => ({ ...d, [kind]: Array.from(groups.values()).flat() }));
          pending.delete(key);
          setMovementsLoading(pending.size > 0);
          setMoreMovements(more.size > 0);
        }, e => { if (!disposed) setError(friendly(e)); }));
      }
    }
    setMovementsLoading(pending.size > 0);
    return () => { disposed = true; stops.forEach(stop => stop()); };
  }, [profile, demo, classIds, periodStart, periodEnd, pageCount, attendanceReport]);

  const attendanceScope = JSON.stringify([profile?.schoolId, selectedClass, attendanceDate]);
  const [loadedAttendance, setLoadedAttendance] = useState("");
  useEffect(() => {
    setLoadedAttendance("");
    if (!db || !profile || demo || page !== "Frequência" || !selectedClass || !attendanceDate) return;
    const database = db;
    const received = new Set<string>();
    const stops = (["attendanceSessions", "attendanceRecords"] as const).map(kind => {
      const base = collection(database, "schools", profile.schoolId, kind);
      return onSnapshot(query(base, where("classId", "==", selectedClass), where("date", "==", attendanceDate)), snap => {
        setData(current => ({ ...current, [kind]: snap.docs.map(row => ({ ...normalize(row.data()), id: row.id })) }));
        received.add(kind);
        if (received.size === 2) setLoadedAttendance(attendanceScope);
      }, error => setError(friendly(error)));
    });
    return () => stops.forEach(stop => stop());
  }, [profile, demo, page, selectedClass, attendanceDate, attendanceScope]);

  const [studentCount, setStudentCount] = useState<number | null>(null);
  const [classCounts, setClassCounts] = useState<Record<string, number>>({});
  const [countRevision, refreshCounts] = useState(0);
  const [highActivity, setHighActivity] = useState(false);
  useEffect(() => {
    if (!db || !profile || demo || profile.role !== "admin" || page !== "Dashboard") return;
    return onSnapshot(query(collection(db, "schools", profile.schoolId, "creationRates"), where("count", ">=", 100), limit(1)),
      snap => setHighActivity(!snap.empty), e => setError(friendly(e)));
  }, [profile, demo, page]);
  useEffect(() => {
    if (!db || !profile || demo || profile.role !== "admin") return;
    let disposed = false;
    const base = collection(db, "schools", profile.schoolId, "students");
    const active = where("active", "==", true);
    if (page === "Dashboard") {
      setStudentCount(null);
      void getCountFromServer(query(base, active)).then(result => {
        if (!disposed) setStudentCount(result.data().count);
      }).catch(e => { if (!disposed) setError(friendly(e)); });
    }
    if (page === "Turmas") {
      void Promise.all(classIds.split(",").filter(Boolean).map(async cid => {
        const result = await getCountFromServer(query(base, active, where("classId", "==", cid)));
        return [cid, result.data().count] as const;
      })).then(rows => { if (!disposed) setClassCounts(Object.fromEntries(rows)); })
        .catch(e => { if (!disposed) setError(friendly(e)); });
    }
    return () => { disposed = true; };
  }, [profile, demo, page, classIds, countRevision]);
  const [rosterRevision, refreshRoster] = useState(0);
  useEffect(() => {
    if (!profile || demo || !db) return;
    const base = collection(db, "schools", profile.schoolId, "students");
    const stops: (() => void)[] = [];
    const pages = new Map<string, any[]>();
    let disposed = false;
    setData(d => ({ ...d, students: [] }));
    async function load(cid: string) {
      const scope = cid ? [where("classId", "==", cid)] : [];
      let cursor: QueryDocumentSnapshot | undefined;
      do {
        const constraints = [...scope, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : [])];
        const page = await getDocs(query(base, ...constraints, limit(200)));
        if (disposed) return;
        cursor = page.size === 200 ? page.docs[199] : undefined;
        const key = JSON.stringify([cid, cursor?.id]);
        // Fixed document-ID ranges preserve inserts and transfers between pages.
        stops.push(onSnapshot(query(base, ...constraints, ...(cursor ? [endAt(cursor)] : []), limit(201)), snap => {
          if (disposed) return;
          if (snap.size > 200) { refreshRoster(n => n + 1); return; }
          pages.set(key, snap.docs.map(row => ({ ...normalize(row.data()), id: row.id })));
          setData(d => ({ ...d, students: Array.from(pages.values()).flat() }));
        }, e => setError(friendly(e))));
      } while (cursor);
    }
    if (selectedClass && ["Chegadas", "Saídas", "Turmas", "Frequência"].includes(page))
      void load(selectedClass).catch(e => { if (!disposed) setError(friendly(e)); });
    return () => { disposed = true; stops.forEach(stop => stop()); };
  }, [profile, demo, selectedClass, page, rosterRevision]);
  const action = async (name: string, payload: Record<string, unknown>) => {
    if (demo) return demoAction(name, payload);
    if (!db || !auth?.currentUser) throw userError("Entre para continuar.");
    const result = await firestoreAction(db, auth.currentUser.uid, name, payload, profile?.additional ? profile.schoolId : undefined);
    if (["saveStudent", "archiveStudent", "importStudents"].includes(name)) refreshCounts(n => n + 1);
    return result;
  };
  const login = async (email: string, password: string) => {
    if (!auth) throw userError("O acesso está indisponível no momento. Tente novamente mais tarde.");
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };
  const register = async (name: string, email: string, password: string) => {
    if (!auth) throw userError("O cadastro está indisponível no momento. Tente novamente mais tarde.");
    if (!name.trim() || name.trim().length > 100)
      throw userError("Informe seu nome (até 100 caracteres).");
    if (!validPassword(password)) throw userError(passwordRequirements);
    const result = await createUserWithEmailAndPassword(
      auth,
      email.trim(),
      password,
    );
    await updateProfile(result.user, { displayName: name.trim() });
    try {
      await sendEmailVerification(result.user);
    } catch {
      throw userError("Conta criada. Não foi possível enviar o e-mail de verificação. Use o botão de reenvio para tentar novamente.");
    }
  };
  const logout = async () => {
    if (auth?.currentUser) await signOut(auth);
    setDemo(false);
    setProfile(null);
    setData({
      classes: [],
      students: [],
      exits: [],
      arrivals: [],
      departures: [],
      attendanceSessions: [],
      attendanceRecords: [],
    });
    setTeachers([]);
    setSchoolName("Minha escola");
    setError("");
    setPendingAccess(false);
    setNeedsSchool(false);
  };
  const reset = async (email: string) => {
    if (!auth) throw userError("A recuperação de senha está indisponível no momento. Tente novamente mais tarde.");
    await sendPasswordResetEmail(auth, email.trim());
  };
  const audits = async (exitId: string): Promise<Audit[]> => {
    if (demo)
      return (
        JSON.parse(localStorage.getItem("presenca-audit") || "{}")[exitId] || []
      );
    const s = await getDocs(
      collection(db!, `schools/${profile!.schoolId}/exits/${exitId}/audit`),
    );
    return s.docs.map((d) => ({ id: d.id, ...normalize(d.data()) }) as Audit);
  };
  return {
    attendanceLoading: !demo && !!selectedClass && !!attendanceDate && loadedAttendance !== attendanceScope,
    studentCount: demo ? data.students.filter(student => student.active).length : studentCount,
    classCounts: demo ? Object.fromEntries(data.classes.map(c => [c.id, data.students.filter(s => s.classId === c.id && s.active).length])) : classCounts,
    highActivity: !demo && highActivity,
    moreMovements: !demo && moreMovements, movementsLoading: !demo && movementsLoading,
    loadMoreMovements: () => setPageCount(n => n + 1),
    profile,
    ownerId: demo ? demoProfile.id : ownerId,
    invites,
    schools,
    switchSchool: (schoolId: string) => {
      if (!inboxUser || !schools.some(school => school.schoolId === schoolId)) return;
      sessionStorage.setItem("active-school:" + inboxUser.uid, schoolId);
      window.location.reload();
    },
    incomingInvites,
    inboxError,
    verified,
    sendVerification: async () => {
      if (auth?.currentUser) await sendEmailVerification(auth.currentUser);
    },
    checkVerification: async () => {
      const user = auth?.currentUser;
      if (!user) throw userError("Entre para continuar.");
      await user.reload();
      if (!user.emailVerified) throw userError("Abra o link de verificação no seu e-mail e tente novamente.");
      await user.getIdToken(true);
      if (auth?.currentUser === user) setVerified(true);
    },
    participantAction,
    signedInEmail: demo
      ? "marina@escola.exemplo"
      : auth?.currentUser?.email || "",
    data,
    schoolName: demo ? "Escola Horizonte" : schoolName,
    teachers: demo ? [demoProfile] : teachers,
    loading: loading || loadingInvites,
    error,
    clearError: () => setError(""),
    pendingAccess,
    needsSchool,
    suggestedName: auth?.currentUser?.displayName || "",
    createSchool: async (name: string, ownerName: string) => {
      await action("createSchool", { name, ownerName });
    },
    demo,
    enterDemo: () => {
      setError("");
      setDemo(true);
    },
    login,
    register,
    logout,
    reset,
    action,
    audits,
  };
}
