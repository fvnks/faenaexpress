// `searchParams` de Next 16 puede traer un string o un array cuando el
// parámetro se repite en la URL. Todas las pantallas necesitan el primer valor.
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
