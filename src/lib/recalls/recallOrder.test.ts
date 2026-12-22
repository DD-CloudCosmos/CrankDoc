import { expect, it } from 'vitest'
import { sortRecallRows } from './recallOrder'
it('sorts legacy day/month/year and ISO dates chronologically before pagination', () => {
  expect(sortRecallRows([{id:'1',report_received_date:'31/03/2021'},{id:'2',report_received_date:'18/12/2025'},{id:'3',report_received_date:'2023-06-08'}]).map(row=>row.id)).toEqual(['2','3','1'])
})
