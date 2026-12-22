import { expect, it } from 'vitest'
import { buildJobReport, jobKey, newJob, restoreJob } from './diagnosticJob'
import type { DecisionTreeData } from '@/types/database.types'
const data: DecisionTreeData = { nodes: [{ id:'start', type:'question', text:'Test?', safety:'green', options:[{text:'Yes',next:'end'}] }, {id:'end',type:'solution',text:'Potential issue', safety:'red', action:'Seek professional assessment'}] }
it('keeps sessions isolated by bike and guide', () => expect(jobKey('a','1')).not.toBe(jobKey('a','2')))
it('restores a valid path and observation, rejects stale or fabricated paths', () => {
  const job = {...newJob(data), history:['start','end'], observations:{start:'12.4 V'}}
  expect(restoreJob(JSON.stringify(job),data)?.observations.start).toBe('12.4 V')
  expect(restoreJob(JSON.stringify({...job,history:['start','start']}),data)).toBeNull()
  expect(restoreJob(JSON.stringify(job),{nodes:[...data.nodes,{id:'changed',type:'solution',text:'New',safety:'green'}]})).toBeNull()
})
it('report includes observed answers, notes and unconfirmed result', () => {
  const report = buildJobReport({...newJob(data), history:['start','end'], observations:{start:'12.4 V'}},data,'Starting','A bike')
  expect(report).toContain('Answer: Yes'); expect(report).toContain('12.4 V'); expect(report).toContain('Not confirmed'); expect(report).toContain('not a certified diagnosis')
})
