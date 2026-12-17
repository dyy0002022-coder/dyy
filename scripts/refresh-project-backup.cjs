// Run with Node after updating the project pages. Only used on slow or failed navigations.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = read('index.html');
const projects = JSON.parse(index.match(/const projects=(\[.*?\]),screens/)[1]);
const pages = Object.fromEntries(projects.map(({url}) => [url, read(url)]));
const json = JSON.stringify(pages).replace(/<\//g, '<\\/').replace(/<!--/g,'\\u003c!--');
const block = /(<script type="application\/json" id="project-backup">)[\s\S]*?(<\/script>)/;
if (!block.test(index)) throw new Error('Missing project backup slot');
fs.writeFileSync(path.join(root,'index.html'), index.replace(block, (_,start,end) => start + json + end));
