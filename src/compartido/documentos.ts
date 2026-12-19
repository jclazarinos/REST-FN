/**
 * RN-92 (espejo del backend, FormatoDocumento.RucValido): un RUC tiene 11 dígitos, empieza con 10, 15, 17 o 20, y el
 * último es el verificador de SUNAT (módulo 11): suma de los 10 primeros por los pesos 5,4,3,2,7,6,5,4,3,2;
 * verificador = 11 − (suma mod 11), con 10 → 0 y 11 → 1. Así un RUC mal tipeado se corrige antes de enviarlo.
 */
const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export function rucValido(ruc: string): boolean {
  if (!/^(10|15|17|20)\d{9}$/.test(ruc)) return false;
  const digitos = [...ruc].map(Number);
  const suma = PESOS_RUC.reduce((s, peso, i) => s + peso * digitos[i]!, 0);
  const verificador = (11 - (suma % 11)) % 10;
  return verificador === digitos[10];
}
