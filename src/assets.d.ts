// Files Vite hands over as text: a stylesheet, or a browser script.
declare module "*.css?inline" {
  const text: string;
  export default text;
}
declare module "*.svg?raw" {
  const text: string;
  export default text;
}
declare module "*.js?raw" {
  const text: string;
  export default text;
}
