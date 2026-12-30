// Passes connections from the ERP's web server to the shop, untouched. See docker-compose.erp.yml.
import net from 'node:net';
net.createServer(a => {
  const b = net.connect(8925, process.env.DOOR_TO || 'ajay925-shop'), end = () => { a.destroy(); b.destroy(); };
  a.on('error', end).on('close', end).pipe(b); b.on('error', end).on('close', end).pipe(a);
}).listen(+process.env.DOOR_PORT || 8925, () => console.log('The door to the shop is open.'));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
