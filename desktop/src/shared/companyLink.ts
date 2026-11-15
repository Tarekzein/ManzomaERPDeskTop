/**
 * A company website link (https://erp.example.com/app/company_x) carries both the
 * server address and the company code. Plain server addresses pass through.
 */
export function splitCompanyLink(raw: string): { server: string; company?: string } {
  const value = raw.trim()
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
    const match = /^(.*?)\/app\/([a-z0-9_]{2,40})(?:\/.*)?$/.exec(url.pathname)
    if (match) return { server: `${url.protocol}//${url.host}${match[1]}`, company: match[2] }
  } catch { /* Not a URL: the server dialog reports it when testing. */ }
  return { server: value }
}
