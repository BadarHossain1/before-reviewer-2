// The browser build reads an ArrayBuffer. We use it in tests too, so tests run what users run.
declare module "mammoth/mammoth.browser.js" {
  import mammoth from "mammoth";
  export default mammoth;
}
