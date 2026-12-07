export const passwordRequirements = "Use no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.";
// Mesmos caracteres não alfanuméricos aceitos pela política do Firebase Auth.
const specialCharacters = `^$*.[]{}()?"!@#%&/\\,><':;|_~`;
export function validPassword(password) {
  return typeof password === "string" && password.length >= 8
    && /[A-Z]/.test(password) && /[0-9]/.test(password)
    && [...password].some(character => specialCharacters.includes(character));
}
