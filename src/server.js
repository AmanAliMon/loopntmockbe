const app = require('./app');
const config = require('./config');
require('./db');

app.listen(config.port, () => {
  console.log(`SIBMS API listening on http://localhost:${config.port}`);
  console.log(`API base:  http://localhost:${config.port}/api/v1`);
  console.log(`MCP:       http://localhost:${config.port}/mcp`);
  console.log(`Health:    http://localhost:${config.port}/health`);
});