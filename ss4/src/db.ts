import {DatabaseSync} from 'node:sqlite';
export type Product={id:string,name:string,category:string,brand:string,price:number,stock:number,version:number};
export type Filter={category:string,brands:string[],min:number,max:number,sort:'price-asc'|'price-desc'|'name',page:number};
export class Repository {
  db:DatabaseSync;
  reads=0;
  constructor(file=':memory:'){
    this.db=new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=2000;
      CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,name TEXT,category TEXT,brand TEXT,price INTEGER NOT NULL CHECK(price>=0),stock INTEGER NOT NULL CHECK(stock>=0),version INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS epochs(name TEXT PRIMARY KEY,v INTEGER NOT NULL);
      INSERT OR IGNORE INTO epochs VALUES('catalog',1),('category',1);
      CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,product TEXT NOT NULL,qty INTEGER NOT NULL CHECK(qty>0),status TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS carts(user TEXT PRIMARY KEY,value TEXT NOT NULL,version INTEGER NOT NULL);
      INSERT OR IGNORE INTO products VALUES('A','Phone A','phone','acme',100000,300,1),('B','Phone B','phone','nova',200000,50,1),('C','Laptop C','laptop','acme',900000,80,1);`);
  }
  version(id:string){return (this.db.prepare('SELECT version FROM products WHERE id=?').get(id) as {version:number}|undefined)?.version;}
  epoch(name:string){return Number(this.db.prepare('SELECT v FROM epochs WHERE name=?').get(name)?.v??0);}
  bump(name:string){this.db.prepare('UPDATE epochs SET v=v+1 WHERE name=?').run(name);}
  findById(id:string){this.reads++;return (this.db.prepare('SELECT * FROM products WHERE id=?').get(id)??null) as Product|null;}
  tx<T>(f:()=>T):T {this.db.exec('BEGIN IMMEDIATE');try{const v=f();this.db.exec('COMMIT');return v;}catch(e){this.db.exec('ROLLBACK');throw e;}}
  update(id:string,dto:{price?:number,stock?:number}){
    if(dto.price===undefined&&dto.stock===undefined)throw Error('Empty update');
    for(const v of [dto.price,dto.stock])if(v!==undefined&&(!Number.isSafeInteger(v)||v<0))throw Error('Invalid value');
    return this.tx(()=>{const row=this.db.prepare('UPDATE products SET price=COALESCE(?,price),stock=COALESCE(?,stock),version=version+1 WHERE id=? RETURNING *').get(dto.price??null,dto.stock??null,id) as Product|undefined;
      if(!row)throw Error('Product not found');this.bump('catalog');return row;});
  }
  list(f:Filter){
    this.reads++;const args:(string|number)[]=[f.min,f.max];let where='price BETWEEN ? AND ?';
    if(f.category!=='all'){where+=' AND category=?';args.push(f.category);}
    if(f.brands.length){where+=' AND brand IN ('+f.brands.map(()=>'?').join(',')+')';args.push(...f.brands);}
    const sorts={'price-asc':'price ASC','price-desc':'price DESC','name':'name ASC'};
    const total=Number(this.db.prepare('SELECT count(*) n FROM products WHERE '+where).get(...args)?.n);
    const items=this.db.prepare('SELECT * FROM products WHERE '+where+' ORDER BY '+sorts[f.sort]+', id LIMIT 20 OFFSET ?').all(...args,(f.page-1)*20);
    return {items,total,page:f.page,pageSize:20};
  }
  categories(){this.reads++;return this.db.prepare('SELECT DISTINCT category FROM products ORDER BY category').all();}
  cartVersion(user:string){return Number(this.db.prepare('SELECT version FROM carts WHERE user=?').get(user)?.version??0);}
  cart(user:string){this.reads++;const row=this.db.prepare('SELECT value FROM carts WHERE user=?').get(user);return row?JSON.parse(String(row.value)):[];}
  setCart(user:string,items:unknown[]){this.db.prepare('INSERT INTO carts VALUES(?,?,1) ON CONFLICT(user) DO UPDATE SET value=excluded.value,version=version+1').run(user,JSON.stringify(items));}
  close(){this.db.close();}
}
