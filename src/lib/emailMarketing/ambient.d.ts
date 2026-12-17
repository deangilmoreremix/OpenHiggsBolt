declare module 'mjml-browser' {
  const mjml2html: (mjml: string, options?: Record<string, unknown>) => Promise<{ html: string; errors: { formattedMessage?: string; message?: string }[] }>
  export default mjml2html
}
