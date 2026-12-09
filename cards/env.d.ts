declare module "virtual:card-words" {
  const words: Record<string, Record<string, string | [string, string]>>;
  export default words;
}
