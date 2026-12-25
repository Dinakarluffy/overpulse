import assert from 'node:assert/strict'
import WebSocket from 'ws'
import {once} from 'node:events'
export const base=process.env.BASE_URL||'http://127.0.0.1:8787'
export const wsUrl=base.replace(/^http/,'ws')+'/ws?matchId=demo&since='
const get=async p=>(await fetch(base+p)).json()
assert.match(await (await fetch(base)).text(),/Krikbuzz Live/)
assert.deepEqual(await get('/api/health'),{status:'ok'})
assert.equal((await get('/api/matches')).matches[0].id,'demo')
const snapshot=await get('/api/matches/demo')
assert.equal(snapshot.id,'demo')
assert.ok(Number.isSafeInteger(snapshot.lastSeq))
const client=new WebSocket(wsUrl+snapshot.lastSeq)
await once(client,'open',{signal:AbortSignal.timeout(6000)})
client.close()
console.log('PASS assets, health, SQLite demo, snapshot and WS handshake')
