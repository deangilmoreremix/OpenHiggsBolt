/* eslint-disable @typescript-eslint/no-explicit-any */
// Node side of the STAND-IN host for the VO-10 campaign runs. It runs the REAL host-side code (src/lib/outreach/personalPageHost.ts, personalPagePublish.ts) on top of the REAL
// server functions of Video Pages (src/lib/landingPages/server/*: createPage, updatePage with its publish gate, addContacts, setContactVariant, setLinkRevoked, recordEvent,
// submitLead, recordInteractions) over an IN-MEMORY database (fakedb.js). Only the database and the HTTP/auth shell are stand-ins.
import { createPersonalPage, type PersonalPageApi } from '../../src/lib/outreach/personalPageHost'
import { publishMasterPage, holdPersonalLinks, type PublishApi } from '../../src/lib/outreach/personalPagePublish'
import * as pages from '../../src/lib/landingPages/server/pages.js'
import * as admin from '../../src/lib/landingPages/server/contactVariantAdmin.js'
import { makeDb } from './fakedb.js'

export const USER = 'user_standin'
export function makeHost() {
  const db: any = makeDb()
  const calls = { createPage: 0, addContacts: 0, setContactVariant: 0, removeContact: 0, updatePage: 0, revoke: 0, restore: 0, getPage: 0 }
  const api: PersonalPageApi & PublishApi = {
    createPage: async (input) => { calls.createPage++; return pages.createPage(db, USER, input) },
    getPage: async (id) => { calls.getPage++; return pages.getOwnedPage(db, USER, id) },
    addContacts: async (pageId, contacts) => { calls.addContacts++; return pages.addContacts(db, USER, pageId, contacts) },
    setContactVariant: async (pageId, contactId, variant) => { calls.setContactVariant++; return admin.setContactVariant(db, USER, pageId, contactId, variant) },
    removeContact: async (pageId, contactId) => { calls.removeContact++; return pages.removeContact(db, USER, pageId, contactId) },
    updatePage: async (pageId, patch) => { calls.updatePage++; return pages.updatePage(db, USER, pageId, patch) },
    revokeContactLink: async (pageId, contactId) => { calls.revoke++; return admin.setLinkRevoked(db, USER, pageId, contactId, true) },
    restoreContactLink: async (pageId, contactId) => { calls.restore++; return admin.setLinkRevoked(db, USER, pageId, contactId, false) },
  }
  const origin = 'https://go.standin.test'
  return {
    db, api, calls, origin,
    createPersonalPage: (input: any) => createPersonalPage(api, input || {}, origin),
    publish: (pageId: string) => publishMasterPage(api, pageId),
    hold: (pageId: string, input: any) => holdPersonalLinks(api, pageId, input || {}),
  }
}
export type Host = ReturnType<typeof makeHost>
