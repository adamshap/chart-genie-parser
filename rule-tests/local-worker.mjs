import { createServer } from "node:http";
import { Readable } from "node:stream";
import worker from "../worker.mjs";

const port = Number(process.env.CHART_GENIE_TEST_PORT || 8789);
const server = createServer(async (incoming, outgoing) => {
  const request = new Request(`http://127.0.0.1:${port}${incoming.url}`, {
    method: incoming.method,
    headers: incoming.headers,
    ...(incoming.method === "POST" ? { body: Readable.toWeb(incoming), duplex: "half" } : {}),
  });
  try {
    const response = await worker.fetch(request, {});
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    outgoing.writeHead(500).end();
  }
});
server.listen(port, "127.0.0.1", () => console.log(server.address().port));
