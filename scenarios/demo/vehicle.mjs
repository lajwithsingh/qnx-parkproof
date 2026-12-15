// [source service, input kind, destination, earliest tick, optional output kind]
export const vehicle = {
  id: 'parkproof-ev-v1',
  names: ['Charge', 'Cache', 'AppSync', 'History', 'Display', 'Telemetry'],
  inputs: [
    { tick: 1, request: 'R1', kind: 'charge_done', from: 'Charger', to: 'Charge' },
    { tick: 3, request: 'R2', kind: 'refresh', from: 'Driver', to: 'AppSync' }
  ],
  routes: {
    fast: [['Charge','charge_done','Cache',1], ['Cache','charge_done','AppSync',1]],
    slow: [['Charge','charge_done','AppSync',1], ['AppSync','charge_done','Cache',2],
      ['AppSync','charge_done','Charge',2,'receipt']]
  },
  common: [
    ['Cache','charge_done','History',2],
    ['AppSync','refresh','Cache',3],
    ['Cache','refresh','AppSync',5,'result'],
    ['AppSync','result','History',7],
    ['History','result','Display',9],
    ['Display','result','Telemetry',10]
  ],
  regression: ['History','charge_done','Cache',2],
  idempotent: ['charge_done','receipt','refresh','result'],
  required: [
    ['R1','charge_done',['Charge','Cache','History','AppSync']],
    ['R2','refresh',['AppSync','Cache']],
    ['R2','result',['AppSync','History','Display','Telemetry']],
    ['R1','receipt',['Charge'],'slow']
  ]
}
