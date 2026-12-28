// Only the server chooses the recipient. Never expose configuration to the client.
export async function sendSupportMail(ticket, env, fetcher = fetch) {
  const to = (env.ADMIN_EMAIL || env.REVIEWER_EMAIL || '').trim();
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return 'not_configured';
  try {
    const response = await fetcher('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { authorization: 'Bearer '+env.RESEND_API_KEY, 'content-type': 'application/json', 'Idempotency-Key': 'support/'+ticket.id },
      body: JSON.stringify({from: env.MAIL_FROM, to: [to], subject: 'GateBasket: '+ticket.category+' · '+ticket.id,
        text: ['Ticket: '+ticket.id, 'Category: '+ticket.category, 'Name: '+ticket.name, 'Account email: '+ticket.email, 'Submitted: '+new Date(ticket.stamp).toISOString(), '', ticket.body].join('\n')})
    });
    return response.ok ? 'accepted' : 'failed';
  } catch { return 'failed'; }
}
