import net from "node:net";

// WHOIS over TCP port 43 for Node.
export function whoisNode(server, query, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let data = "";
    const sock = net.connect(43, server, () => sock.write(query + "\r\n"));
    sock.setTimeout(timeoutMs, () => { sock.destroy(); reject(new Error("WHOIS timeout")); });
    sock.on("data", (c) => { data += c.toString("utf8"); });
    sock.on("end", () => resolve(data));
    sock.on("error", reject);
  });
}
