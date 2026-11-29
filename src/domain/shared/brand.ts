declare const brandSymbol: unique symbol;

/**
 * A nominal type: `Brand<string, 'Email'>` is a string the type system will not confuse with any
 * other string. Values are only created by a parser ("parse, don't validate", AGENTS.md §10.1),
 * so holding one is proof that validation already happened.
 */
export type Brand<T, Name extends string> = T & { readonly [brandSymbol]: Name };
