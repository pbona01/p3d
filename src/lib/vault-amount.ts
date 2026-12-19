export function isValidSavingsAmount(amount: number): boolean {
  return Number.isSafeInteger(amount) && amount > 0;
}
