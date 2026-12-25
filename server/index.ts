import {DurableObject} from 'cloudflare:workers'
import {Hono} from 'hono'
type Env={ROOM:DurableObjectNamespace<MatchRoom>}
const app=new Hono<{Bindings:Env}>()
app.get('/api/health',c=>c.json({status:'ok'}))
app.all('*',c=>c.env.ROOM.getByName('demo').fetch(c.req.raw))
export default app

export class MatchRoom extends DurableObject<Env>{
  constructor(ctx:DurableObjectState,env:Env){
    super(ctx,env)
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY)")
    ctx.storage.sql.exec("INSERT OR IGNORE INTO matches VALUES('demo')")
  }
  async fetch(request:Request){
    const path=new URL(request.url).pathname
    const match=this.ctx.storage.sql.exec('SELECT id FROM matches').one()
    if(path==='/api/matches')return Response.json({matches:[match]})
    if(path==='/api/matches/demo')return Response.json({...match,lastSeq:0})
    if(path==='/ws' && request.headers.get('Upgrade')?.toLowerCase()==='websocket'){
      const [client,server]=Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server)
      return new Response(null,{status:101,webSocket:client})
    }
    return new Response('Not found',{status:404})
  }
  webSocketClose(ws:WebSocket){ws.close()}
}
