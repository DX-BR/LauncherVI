// Imports de texto puro do Vite (ex.: scripts PowerShell embutidos).
declare module '*?raw' {
  const conteudo: string
  export default conteudo
}
