import { createFakeSes } from './fake-ses.js';

const PORT = 8005;
const { server } = createFakeSes();
server.listen(PORT, () => console.log(`fake SES listening on :${PORT}`));
process.on('SIGTERM', () => server.close());
