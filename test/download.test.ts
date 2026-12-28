import http from 'http'
import type { AddressInfo } from 'net'
import { jest } from '@jest/globals'

jest.unstable_mockModule('../steps/get/options.js', () => ({
  default: { rps: 8, gotOptions: { retry: { limit: 1 } } },
}))

const { downloadFile } = await import('../steps/get/utils.js')

describe('Download file', () => {
  let server: http.Server
  let failure: (req: http.IncomingMessage, res: http.ServerResponse) => void
  let requests: number

  beforeEach((done) => {
    requests = 0
    server = http.createServer((req, res) => {
      requests++
      if (requests === 1) failure(req, res)
      else res.end('simulation')
    })
    server.listen(0, '127.0.0.1', done)
  })

  afterEach((done) => {
    server.close(done)
  })

  const download = () => downloadFile(`http://127.0.0.1:${(server.address() as AddressInfo).port}/sim.html`)

  test('Retries when the connection is reset', async () => {
    failure = (req) => req.socket.destroy()
    const { statusCode, body } = await download()
    expect(statusCode).toBe(200)
    expect(body.toString()).toBe('simulation')
    expect(requests).toBe(2)
  })

  test('Retries when the server is unavailable', async () => {
    failure = (_, res) => res.writeHead(503).end()
    const { statusCode } = await download()
    expect(statusCode).toBe(200)
    expect(requests).toBe(2)
  })

  test('Returns a 403 without retrying', async () => {
    failure = (_, res) => res.writeHead(403).end()
    const { statusCode } = await download()
    expect(statusCode).toBe(403)
    expect(requests).toBe(1)
  })
})
