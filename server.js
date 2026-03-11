
const path = require('path')
const express = require('express')

const app = express();
const PORT = process.env.PORT || 3000

const publicDir = __dirname;

app.use(express.static(publicDir))

app.get('/', (req, res) => {
  res.sendFile(path.join(publicDir, 'Index.html'))
})

app.use((req, res) => {
  res.status(404).send('Page not found');
})

app.listen(PORT, () => {
  console.log(`KGL server running on http://localhost:${PORT}`);
})

