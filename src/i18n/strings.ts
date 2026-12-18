/**
 * F67: kiểu của một nhóm chữ giao diện lấy từ bản tiếng Việt (bản gốc). Mọi chuỗi literal thành `string`,
 * nên bản tiếng Anh `satisfies` kiểu này: thiếu khoá hay thừa khoá thì `tsc` báo ngay.
 */
export type Strings<T> = { -readonly [K in keyof T]: T[K] extends string ? string : Strings<T[K]> }
