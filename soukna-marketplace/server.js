
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');

const app = express();
app.use(cors()); app.use(express.json({limit:'10mb'}));
app.use(express.static(path.join(__dirname,'public')));
const upload = multer({dest:path.join(__dirname,'uploads')});
let db;

async function init(){
  fs.mkdirSync(path.join(__dirname,'data'),{recursive:true});
  fs.mkdirSync(path.join(__dirname,'uploads'),{recursive:true});
  db = await open({filename:path.join(__dirname,'data/soukna.sqlite'),driver:sqlite3.Database});
  await db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS shops(id INTEGER PRIMARY KEY, name TEXT, city TEXT, description TEXT, phone TEXT, logo TEXT);
    CREATE TABLE IF NOT EXISTS products(
      id INTEGER PRIMARY KEY, name TEXT, description TEXT, category TEXT, subcategory TEXT,
      price REAL, image TEXT, color TEXT, material TEXT, size TEXT, dimensions TEXT,
      pattern TEXT, style TEXT, shop_id INTEGER, city TEXT, available INTEGER,
      stock INTEGER, keywords TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(shop_id) REFERENCES shops(id));
    CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, customer TEXT, phone TEXT, address TEXT, items TEXT, total REAL, status TEXT DEFAULT 'Nouvelle', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
  `);
  const count = await db.get('SELECT COUNT(*) n FROM products');
  if(!count.n){
    const seed = JSON.parse(fs.readFileSync(path.join(__dirname,'data/seed.json'),'utf8'));
    const insShop = await db.prepare('INSERT INTO shops(id,name,city,description,phone,logo) VALUES(?,?,?,?,?,?)');
    for(const s of seed.shops) await insShop.run(s.id,s.name,s.city,s.description,s.phone,s.logo);
    await insShop.finalize();
    const ins = await db.prepare(`INSERT INTO products(id,name,description,category,subcategory,price,image,color,material,size,dimensions,pattern,style,shop_id,city,available,stock,keywords) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for(const p of seed.products) await ins.run(p.id,p.name,p.description,p.category,p.subcategory,p.price,p.image,p.color,p.material,p.size,p.dimensions,p.pattern,p.style,p.shop_id,p.city,p.available,p.stock,p.keywords);
    await ins.finalize();
  }
}
const colors=['beige','blanc','noir','gris','mauve','rose','bleu','vert','marron','rouge','jaune'];
function parseQuery(q){
  const s=(q||'').toLowerCase(), out={};
  const cats=['Vêtements','Chaussures','Sacs et accessoires','Rideaux','Tapis','Coussins','Linge de maison','Décoration','Mobilier','Beauté'];
  const keys=[['vetement','robe','chemise','pantalon','vêtement'],['chaussure','basket','sandale'],['sac','accessoire'],['rideau'],['tapis'],['coussin'],['linge','drap','serviette'],['deco','décoration','vase'],['canapé','canape','table','chaise','mobilier'],['beauté','beaute','soin']];
  for(let i=0;i<keys.length;i++) if(keys[i].some(k=>s.includes(k))){out.category=cats[i];break;}
  for(const c of colors) if(s.includes(c)){out.color=c;break;}
  const budget=s.match(/(?:moins de|max(?:imum)?|<|budget de)\s*(\d+)/); if(budget) out.maxPrice=Number(budget[1]);
  const dim=s.match(/(\d+(?:[.,]\d+)?)\s*(?:mètre|metre|m)\b/); if(dim) out.dimension=dim[1].replace(',','.');
  const size=s.match(/\b(XXS|XS|S|M|L|XL|XXL|3[6-9]|4[0-5])\b/i); if(size) out.size=size[1].toUpperCase();
  for(const m of ['cuir','coton','lin','velours','bois','polyester']) if(s.includes(m)) out.material=m;
  return out;
}
app.get('/api/health',async(req,res)=>res.json({ok:true,products:(await db.get('SELECT COUNT(*) n FROM products')).n,ai:'non connecté — recherche locale active'}));
app.get('/api/shops',async(req,res)=>res.json(await db.all('SELECT s.*,COUNT(p.id) product_count FROM shops s LEFT JOIN products p ON p.shop_id=s.id GROUP BY s.id ORDER BY product_count DESC')));
app.get('/api/products',async(req,res)=>{
  const q=(req.query.q||'').trim(), parsed=parseQuery(q);
  const filters={...parsed,...req.query};
  let sql='SELECT p.*,s.name shop_name FROM products p JOIN shops s ON s.id=p.shop_id WHERE 1=1', args=[];
  const add=(cl,v)=>{sql+=' AND '+cl;args.push(v)};
  if(filters.category) add('p.category=?',filters.category);
  if(filters.color) add('p.color LIKE ?',`%${filters.color}%`);
  if(filters.material) add('p.material LIKE ?',`%${filters.material}%`);
  if(filters.city) add('p.city=?',filters.city);
  if(filters.size) add('(p.size LIKE ? OR p.dimensions LIKE ?)',`%${filters.size}%`),args.push(`%${filters.size}%`);
  if(filters.maxPrice) add('p.price<=?',Number(filters.maxPrice));
  if(filters.max) add('p.price<=?',Number(filters.max));
  if(filters.min) add('p.price>=?',Number(filters.min));
  if(q){
    const terms=q.toLowerCase().split(/\s+/).filter(w=>w.length>2 && !['moins','avec','pour','dans','une','des','les','de','du','the'].includes(w));
    if(terms.length){sql+=' AND ('+terms.map(()=>'(lower(p.name||"") LIKE ? OR lower(p.description||"") LIKE ? OR lower(p.keywords||"") LIKE ?)').join(' OR ')+')'; for(const t of terms) args.push(`%${t}%`,`%${t}%`,`%${t}%`);}
  }
  const sort=req.query.sort||'relevance';
  if(sort==='price-asc') sql+=' ORDER BY p.price ASC'; else if(sort==='price-desc') sql+=' ORDER BY p.price DESC'; else sql+=' ORDER BY p.available DESC, p.id DESC';
  const total=(await db.get('SELECT COUNT(*) n FROM ('+sql+')',args)).n;
  const page=Math.max(1,Number(req.query.page)||1), limit=Math.min(100,Number(req.query.limit)||100);
  const rows=await db.all(sql+' LIMIT ? OFFSET ?',...args,limit,(page-1)*limit);
  res.json({products:rows,total,page,filters:parsed});
});
app.get('/api/products/:id',async(req,res)=>{const p=await db.get('SELECT p.*,s.name shop_name,s.phone shop_phone,s.description shop_description FROM products p JOIN shops s ON s.id=p.shop_id WHERE p.id=?',req.params.id);p?res.json(p):res.sendStatus(404)});
app.post('/api/products',upload.array('images',6),async(req,res)=>{
  const b=req.body; const img=req.files?.[0]?'/uploads/'+path.basename(req.files[0].path):(b.image||'');
  const r=await db.run(`INSERT INTO products(name,description,category,subcategory,price,image,color,material,size,dimensions,pattern,style,shop_id,city,available,stock,keywords) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  b.name,b.description,b.category,b.subcategory,b.price,img,b.color,b.material,b.size,b.dimensions,b.pattern,b.style,Number(b.shop_id)||1,b.city||'Tunis',1,Number(b.stock)||1,b.keywords||'');
  res.json({id:r.lastID});
});
app.patch('/api/products/:id',async(req,res)=>{const b=req.body;const fields=['price','stock','available','name','description'];for(const f of fields)if(b[f]!==undefined)await db.run(`UPDATE products SET ${f}=? WHERE id=?`,b[f],req.params.id);res.json({ok:true})});
app.post('/api/orders',async(req,res)=>{const {customer,phone,address,items,total}=req.body;const r=await db.run('INSERT INTO orders(customer,phone,address,items,total) VALUES(?,?,?,?,?)',customer,phone,address,JSON.stringify(items),total);res.json({id:r.lastID,status:'Commande de démonstration enregistrée'})});
app.get('/api/orders',async(req,res)=>res.json(await db.all('SELECT * FROM orders ORDER BY id DESC')));
app.post('/api/visual-search',upload.single('image'),async(req,res)=>{
  // Démo sans modèle vision : couleur dominante extraite côté navigateur puis comparaison catalogue.
  const color=(req.body.color||'').toLowerCase(), q=(req.body.description||'').toLowerCase();
  let rows=await db.all('SELECT p.*,s.name shop_name FROM products p JOIN shops s ON s.id=p.shop_id WHERE p.available=1');
  if(color) rows=rows.filter(p=>p.color.toLowerCase().includes(color));
  if(q){const terms=q.split(/\s+/).filter(t=>t.length>2);rows=rows.map(p=>({...p,score:terms.reduce((n,t)=>n+((p.name+' '+p.description+' '+p.keywords).toLowerCase().includes(t)?1:0),0)})).sort((a,b)=>(b.score||0)-(a.score||0));}
  res.json({products:rows.slice(0,60),total:rows.length,mode:'similarité de démonstration par couleur + description; aucune IA visuelle connectée'});
});
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public/index.html')));
const PORT=process.env.PORT||3000;
init().then(()=>app.listen(PORT,()=>console.log('SOUKNA disponible sur http://localhost:'+PORT)));
