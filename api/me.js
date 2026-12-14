'use strict'

const { getSession, publicUser, json, COOKIE_NAME, roleLabel, isAdminRole, isStaffRole } = require('./_lib/auth')
const store = require('./_lib/store')

function parseCookies(header) {
  const out = {}
  if (!header) return out
  String(header).split(';').forEach((part) => {
    const i = part.indexOf('=')
    if (i < 1) return
    const k = part.slice(0, i).trim()
    const v = part.slice(i + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  })
  return out
}

module.exports = async function handler(req, res) {
  // 内置账号
  const session = getSession(req)
  if (session && session.user) {
    return json(res, 200, { user: publicUser(session.user) })
  }

  // KV 自助注册账号：解析 token 里的用户名，再从 KV 取
  try {
    const cookies = parseCookies(req.headers ? req.headers.cookie : '')
    const token = cookies[COOKIE_NAME]
    if (token && store.kvEnabled()) {
      // 复用固定文件里不可导出的 verify：用签名部分手工校验
      const crypto = require('crypto')
      const SECRET = process.env.AUTH_SECRET || (() => { throw new Error('AUTH_SECRET is required') })()
      const dot = token.lastIndexOf('.')
      if (dot > 0) {
        const body = token.slice(0, dot)
        const mac = token.slice(dot + 1)
        const expected = crypto
          .createHmac('sha256', SECRET)
          .update(body)
          .digest('base64')
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '')
        if (mac === expected) {
          let payload = null
          try {
            let s = body.replace(/-/g, '+').replace(/_/g, '/')
            while (s.length % 4) s += '='
            payload = JSON.parse(Buffer.from(s, 'base64').toString('utf8'))
          } catch (e) {
            payload = null
          }
          if (payload && payload.exp && Date.now() <= payload.exp) {
            const u = await store.kvGetUser(payload.u)
            if (u && u.active !== false) {
              return json(res, 200, {
                user: {
                  username: u.username,
                  role: u.role,
                  roleLabel: roleLabel(u.role),
                  admin: isStaffRole(u.role),
                },
              })
            }
          }
        }
      }
    }
  } catch (e) {
    // 忽略，按未登录处理
  }

  return json(res, 200, { user: null })
}
