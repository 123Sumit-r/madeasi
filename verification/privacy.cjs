// Heuristic local inspection. Report paths and counts only, never matching values.
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
const {docker,names,project,attach,env}=require('./local.cjs')
attach()
const keys=[env.POSTGRES_PASSWORD,env.DB_PASSWORD,env.JWT_SECRET]
const signatures=[
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{24,}/,
  /(?:^|\s)(?:POSTGRES_PASSWORD|DB_PASSWORD|JWT_SECRET)[ \t]*=[ \t]*["']?[A-Za-z0-9+/_=-]{26,}/m,
  /\b(?:AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{32,})\b/
]
const flagged=new Set()
let count=0
function check(label,value){
  count++
  if(keys.some(k=>value.includes(k))||signatures.some(r=>r.test(value)))flagged.add(label)
}
function inspect(path){
  if(!fs.existsSync(path)||fs.lstatSync(path).isSymbolicLink())return
  if(fs.statSync(path).isDirectory()){
    for(const file of fs.readdirSync(path))inspect(path+'/'+file)
  }else if(!/\.(png|ico|zip|jar|woff2?)$/.test(path) && fs.statSync(path).size<20*1024*1024){
    const raw=fs.readFileSync(path)
    check(path,raw.toString(raw[0]===255&&raw[1]===254?'utf16le':'utf8'))
  }
}
if(fs.existsSync('.git')){
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:20*1024*1024})
  const paths=git('ls-files','--cached','--others','--exclude-standard','-z').split('\0').filter(Boolean)
  for(const path of paths)if(!path.startsWith('.m2/'))inspect(path)
  check('Git diff',git('diff','--','.',':!.m2'))
  console.log('Git file list',paths.length,'excluded Maven cache',paths.filter(p=>p.startsWith('.m2/')).length)
}
for(const dir of ['frontend/dist','backend/target/surefire-reports'])inspect(dir)
for(const file of fs.readdirSync('.verification-logs'))if(file.endsWith('.log'))inspect('.verification-logs/'+file)
for(const name of names){
  const image=docker(['inspect','-f','{{.Image}}',name])
  check(name+' image',docker(['image','inspect',image]))
  check(name+' history',docker(['history','--no-trunc',image]))
  check(name+' logs',docker(['compose','-p',project,'logs','--no-color',name.slice(project.length+1,-2)]))
}
const built=docker(['exec',names[3],'sh','-c','cat /usr/share/nginx/html/index.html /usr/share/nginx/html/assets/*.js'])
check('Served build',built)
console.log('Inspected items',count,'flags',flagged.size,[...flagged])
if(flagged.size)process.exitCode=1

