import type { Context } from './cloud-account.ts'
import { checkLiveTarget, memberOf } from './cloud-application.ts'
import { privateResult, parseObject, stdin, text, type Body } from './cloud-transport.ts'

// Public routes outside the shortcuts. No unrestricted URL or header overrides.
// Authentication, organization creation, key changes and checkout use their own commands.
const routes: Record<string, string[]> = {
  GET: [
    'developer/account', 'developer/signup', 'developer/keys', 'developer/credit', 'developer/credit/purchases/:id',
    'developer/applications', 'developer/webhooks', 'developer/mailbox', 'developer/gmail',
    'partner/usage', 'partner/credit/purchases', 'partner/credit/purchases/:id',
    'partner/catalog/jobs', 'partner/catalog/jobs/:id', 'partner/catalog/usage', 'partner/applications/:id',
    'partner/users/:id/inbox', 'partner/users/:id/mail-source', 'partner/users/:id/gmail',
    'partner/users/:id/application-password', 'partner/inbox/messages', 'partner/inbox/messages/:id',
    'partner/customers/:id/payments', 'partner/tools',
  ],
  POST: [
    'partner/recommendations', 'partner/applications/check', 'partner/applications',
    'partner/applications/:id/answers', 'partner/applications/:id/review',
    'partner/users/:id/inbox', 'partner/users/:id/inbox/sandbox-messages',
    'partner/users/:id/gmail/connect-links', 'partner/customers/:id/payments', 'partner/tools/:id',
  ],
  PUT: ['developer/webhooks', 'developer/mailbox', 'developer/gmail', 'partner/users/:id/mail-source', 'partner/users/:id/application-password'],
  DELETE: ['partner/users/:id', 'partner/users/:id/gmail'],
}

function routeExists(method: string, path: string) {
  const parts = path.slice(1).split('/')
  return path.startsWith('/') && Object.hasOwn(routes, method) && routes[method].some(route => {
    const pattern = route.split('/')
    return parts.length === pattern.length && parts.every((item, i) => pattern[i] === ':id'
      ? /^(?!\.{1,2}$)[a-zA-Z0-9._-]{1,128}$/.test(item)
      : pattern[i] === item)
  })
}

export async function request(ctx: Context) {
  const { flags, api, args: [verb, target] } = ctx
  const method = verb.toUpperCase()
  const [path] = target.split('?')
  if (!routeExists(method, path) || /[#\\\s]/.test(target) || (target !== path && method !== 'GET')) {
    throw new Error('Use a supported relative API route. Email, signup, key changes and checkout have dedicated commands.')
  }
  if (method !== 'GET' && !flags.confirm) throw new Error('Use --confirm to authorize this API write.')
  const sensitive = path.endsWith('/application-password') || path.endsWith('/gmail/connect-links') ||
    path.startsWith('/partner/inbox/messages') || (method === 'PUT' && path === '/developer/webhooks')
  if (sensitive && !flags.private) throw new Error('Use --private to save sensitive results to a protected file.')
  const headers: Record<string, string> = {}
  if (path.startsWith('/developer/') && (flags.member !== undefined || flags.customer !== undefined)) {
    throw new Error('Developer commands use the whole organization. Member and customer scopes require a partner route.')
  }
  if (path.startsWith('/partner/')) {
    if (flags.member !== undefined || path.startsWith('/partner/tools/')) headers['X-Tsenta-Member'] = memberOf(ctx)
    if (flags.customer !== undefined) {
      const customer = text(flags.customer, 'customer')
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(customer)) throw new Error('Invalid customer scope.')
      headers['X-Tsenta-Customer'] = customer
    }
  }
  const apply = method === 'POST' && path === '/partner/applications'
  if (apply) {
    const id = text(flags['idempotency-key'], '--idempotency-key UUID')
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) throw new Error('Use an idempotency UUID.')
    headers['Idempotency-Key'] = id
  }
  let body: Body | undefined
  if (method === 'POST' || method === 'PUT') {
    body = parseObject(await stdin(apply ? 8 * 1024 * 1024 : 1024 * 1024))
    if (apply) {
      if (ctx.env === 'live') checkLiveTarget(body)
      if (body.reviewBeforeSubmit === false && !flags['auto-submit']) throw new Error('Explicit --auto-submit is required to skip review.')
      body.reviewBeforeSubmit = !flags['auto-submit']
    }
  }
  const response = await api(target, { method, headers, body })
  return flags.private ? privateResult(response) : response
}
