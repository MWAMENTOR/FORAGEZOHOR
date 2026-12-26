// FORAGE ZOHOUR - Module 1 : base (comptes, clients, fournisseurs, articles, dépôts)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const PORT = process.env.PORT || 3000;
const FILE = path.join(__dirname, 'donnees', 'data.json');
fs.mkdirSync(path.dirname(FILE), { recursive: true });

const hash = (p, s = crypto.randomBytes(8).toString('hex')) => s + ':' + crypto.scryptSync(p, s, 32).toString('hex');
const verif = (p, h) => hash(p, h.split(':')[0]) === h;

let db;
try {
  db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
} catch (error) {
  const damaged = FILE + '.corrompu-' + Date.now();
  fs.renameSync(FILE, damaged);
  console.error('Base corrompue conservee dans : ' + damaged);
  db = null;
}
db = db || {
  seq: 4, clients: [], fournisseurs: [], articles: [],
  depots: [{ id: 1, nom: 'Magasin Principale' }, { id: 2, nom: 'Atelier' }, { id: 3, nom: 'Produits finis' }],
  users: [{ id: 4, login: 'admin', nom: 'Patron', role: 'patron', pass: hash('admin123') }]
};

let lastBackupDay = '';
const save = () => {
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 1));
  fs.renameSync(FILE + '.tmp', FILE);
  sauve();
};
function sauve() {
  const day = new Date().toISOString().slice(0, 10);
  if (day === lastBackupDay) return;
  const d = path.join(path.dirname(FILE), 'sauvegardes');
  fs.mkdirSync(d, { recursive: true });
  fs.copyFileSync(FILE, path.join(d, `data-${day}.json`));
  lastBackupDay = day;
}
setInterval(sauve, 24 * 60 * 60 * 1000).unref();
['documents','nomenclatures','chantiers','decomptes','paiements','importations','journal'].forEach(k=>db[k]=db[k]||[]);db.stock=db.stock||{};
['avenants','couts','phases','echeanciers'].forEach(k=>db[k]=db[k]||[]);db.stock=db.stock||{};
['appelsOffres','comptesBancaires','cautions','bordereauPrix','situations','attachements','facturesMarche','decomptesProvisoires','encaissements'].forEach(k=>db[k]=db[k]||[]);
(db.documents||[]).forEach(d=>{if(d.reference===undefined&&d.ref)d.reference=d.ref;delete d.ref});
(db.articles||[]).forEach(a=>{if(a.stockMin===undefined)a.stockMin=0});
(db.chantiers||[]).forEach(c=>{if(!c.statut)c.statut='En cours'});
(db.decomptes||[]).forEach(d=>{if(!d.statut)d.statut='Brouillon'});
(db.paiements||[]).forEach(p=>{if(!p.statut)p.statut='Reçu'});
db.parametres={nom:'FORAGE ZOHOUR',tva:20,tauxCautionDefinitive:3,seuilCautions:1000000,delaiCautionHeures:48,delaiRestitutionJours:30,delaiEncaissementJours:30,...(db.parametres||{})};
save();

// Droits : rw = lire et modifier, r = lire seulement
const P = {
  patron: { clients: 'rw', fournisseurs: 'rw', articles: 'rw', depots: 'rw', users: 'rw' },
  comptable: { clients: 'rw', fournisseurs: 'rw', articles: 'rw', depots: 'r' },
  magasinier: { fournisseurs: 'r', articles: 'rw', depots: 'rw' },
  atelier: { articles: 'r', depots: 'r' }
};
const F = { // champs acceptés par fiche
  clients: ['nom', 'tel', 'ville', 'ice'], fournisseurs: ['nom', 'tel', 'ville', 'ice'],
  articles: ['nom', 'famille', 'format', 'type', 'unite', 'prix', 'kgm', 'stockMin'], depots: ['nom'], users: ['login', 'nom', 'role']
};
['documents','nomenclatures','chantiers','decomptes','paiements'].forEach(k=>P.patron[k]='rw');P.patron.stock='r';
P.patron.parametres='rw';
Object.assign(P.comptable,{documents:'rw',chantiers:'rw',decomptes:'rw',paiements:'rw',nomenclatures:'r',stock:'r'});
Object.assign(P.magasinier,{documents:'rw',nomenclatures:'r',stock:'r',chantiers:'r',clients:'r'});
Object.assign(P.atelier,{documents:'rw',nomenclatures:'r',stock:'r'});
Object.assign(F,{documents:['type','date','tiers','depot','depot2','lignes','art','qte','frais','echeance','regle'],nomenclatures:['art','lignes','frais'],
  chantiers:['reference','nom','client','montant','retenue','acompte','date','dateFin','adresse','statut','receptionProvisoire','receptionDefinitive','garantieFin','numero','objet','maitreOuvrage','ice','adresseMaitreOuvrage','aoOrigine','montantHT','tva','montantTTC','localites','revisionPrix','rc','cnss','compteBancaire','tauxRG','plafondRG','dateGarantieFin'],
  decomptes:['chantier','numero','date','designation','mode','qte','pu','tva','statut'],
  paiements:['chantier','date','montant','mode','ref','echeance','statut'],
  avenants:['chantier','date','numero','motif','montant','dateFin','statut'],
  couts:['chantier','date','categorie','designation','montant','reference'],
  phases:['chantier','date','nom','quantite','qtePrevue','statut'],
  echeanciers:['chantier','date','designation','montant','statut']});
Object.assign(F,{
  appelsOffres:['reference','type','objet','acheteurPublic','estimationTTC','cautionProvisoireMontant','dateLimite','lieuExecution','lots','statut','groupement','notes','dateJugement'],
  comptesBancaires:['banque','rib','intitule'],
  cautions:['type','reference','compteBancaire','banque','montant','acheteurPublic','lienType','lienId','lot','intitule','groupement','statut','dateDemande','dateValidation','dateRestitution','dateJugement','pdf'],
  bordereauPrix:['chantier','numero','designation','unite','quantite','puHT'],
  situations:['chantier','numero','date','lignes','signatures','statut'],
  attachements:['chantier','numero','situation','date','lignes','statut'],
  facturesMarche:['chantier','numero','date','ville','client','ice','objet','attachement','lignes','montantHT','tva','tauxTVA','montantTTC','statut'],
  decomptesProvisoires:['chantier','numero','date','lignes','depenses','depensesAnterieures','retenue','revision','acomptesDeduits','montantHT','tva','montantTTC','statut'],
  encaissements:['chantier','numero','date','montant','mode','decompte','reference','statut']
});
const marketCollections=['appelsOffres','comptesBancaires','cautions','bordereauPrix','situations','attachements','facturesMarche','decomptesProvisoires','encaissements'];
const marketDocuments=['decomptes','paiements','situations','attachements','facturesMarche','decomptesProvisoires','encaissements'];
Object.assign(P.patron,{avenants:'rw',couts:'rw',phases:'rw',echeanciers:'rw'});
Object.assign(P.comptable,{avenants:'rw',couts:'rw',phases:'rw',echeanciers:'rw'});
Object.assign(P.patron,{importations:'rw'});
Object.assign(P.comptable,{importations:'rw'});
marketCollections.forEach(k=>{P.patron[k]='rw';P.comptable[k]='rw'});
P.secretariat={...P.comptable};
P.chefChantier={chantiers:'r',situations:'rw',bordereauPrix:'r',attachements:'r',alertes:'r'};
P.atelier={...P.atelier};
P.magasinier.chantiers='r';P.magasinier.phases='rw';P.magasinier.avenants='r';P.magasinier.couts='r';P.magasinier.echeanciers='r';
P.atelier.phases='rw';P.atelier.avenants='r';P.atelier.couts='r';P.atelier.echeanciers='r';
P.patron.journal='r';['patron','comptable','secretariat','magasinier','atelier','chefChantier'].forEach(role=>{if(P[role])P[role].alertes='r'});

// ---- stock et documents ----
const num=t=>t.toUpperCase()+'-'+new Date().getFullYear()+'-'+String(db.documents.filter(d=>d.type===t).length+1).padStart(4,'0');
const art=id=>db.articles.find(a=>a.id==id)||{};
const totalDocument=d=>(d.lignes||[]).reduce((s,l)=>s+Number(l.qte||0)*Number(l.pu||0),0);
const totalFacture=d=>totalDocument(d)*(1+Number(db.parametres?.tva??20)/100);
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const validDateTime=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(d)&&!Number.isNaN(Date.parse(d));
const marketHT=m=>Number(m?.montantHT??m?.montant??0);
const marketTTC=m=>Number(m?.montantTTC||marketHT(m)*(1+Number(m?.tva??20)/100));
const nextMarketNumber=(collection,marketId,prefix)=>{
  const used=db[collection].filter(x=>x.chantier==marketId).map(x=>Number(String(x.numero||'').match(/(\d+)$/)?.[1]||0));
  return`${prefix}-${String(Math.max(0,...used)+1).padStart(3,'0')}`;
};
const audit=(user,action,collection,record,fields=[],note='')=>{
  db.journal.push({id:++db.seq,date:new Date().toISOString(),user:user.nom,role:user.role,action,collection,
    recordId:record?.id,reference:record?.num||record?.ref||record?.nom||`#${record?.id}`,fields:[...new Set(fields)],note});
};
function alertes(user){
  const today=new Date().toISOString().slice(0,10);
  const stock=db.articles.flatMap(a=>{
    const minimum=Number(a.stockMin||0),available=Object.entries(db.stock).filter(([key])=>key.startsWith(a.id+':')).reduce((s,[,q])=>s+Number(q||0),0);
    return minimum>0&&available<=minimum?[{article:a.nom,available,minimum}]:[];
  });
  let factures=[],marches=[],appels=[],cautions=[],travaux=[];
  if(['patron','comptable','secretariat'].includes(user.role)){
    factures=db.documents.filter(d=>['facture','facture_f'].includes(d.type)&&d.statut==='validé'&&d.echeance&&d.echeance<today)
      .map(d=>{
        const total=totalFacture(d),solde=Math.max(0,total-Number(d.regle||0)),tier=db[d.type==='facture'?'clients':'fournisseurs'].find(x=>x.id==d.tiers);
        return{num:d.num,type:d.type,echeance:d.echeance,tier:tier?.nom||'—',solde};
      }).filter(d=>d.solde>0.009);
    const sumFor=(list,id,key)=>list.filter(x=>x.chantier==id).reduce((s,x)=>s+Number(x[key]||0),0);
    const validated=db.facturesMarche.filter(f=>['Validée','Clôturée'].includes(f.statut));
    marches=db.chantiers.map(c=>{
      const budget=Number(c.montant||0)+sumFor(db.avenants.filter(a=>a.statut!=='Annulé'),c.id,'montant');
      const net=sumFor(validated,c.id,'montantTTC'),recu=Number(c.acompte||0)+sumFor(db.encaissements,c.id,'montant');
      return{chantier:c.nom,solde:net-recu,budget,net,recu,dateFin:c.dateFin,reference:c.reference,statut:c.statut||'En cours'};
    }).filter(c=>c.solde>0.009);
    db.echeanciers.forEach(e=>{
      if(e.statut!=='Réglé'&&e.statut!=='Annulé'&&e.date&&e.date<=today){
        marches.push({chantier:(db.chantiers.find(c=>c.id==e.chantier)||{}).nom||e.designation,solde:Number(e.montant||0),dateFin:e.date,reference:e.designation,statut:'Échéance échue'});
      }
    });
    db.paiements.forEach(p=>{
      if(p.statut==='En retard'||(p.echeance&&p.echeance<today&&p.statut==='Prévu')){
        marches.push({chantier:(db.chantiers.find(c=>c.id==p.chantier)||{}).nom||'Paiement',solde:Number(p.montant||0),dateFin:p.echeance,reference:p.ref||p.mode,statut:'Paiement en retard'});
      }
    });
    const now=Date.now(),hours=Number(db.parametres.delaiCautionHeures||48),immobilized=db.cautions.filter(c=>c.statut!=='Restituée').reduce((s,c)=>s+Number(c.montant||0),0);
    db.appelsOffres.forEach(a=>{
      const days=Math.ceil((Date.parse(a.dateLimite)-now)/86400000);
      if([7,3,1,0].includes(days))appels.push({reference:a.reference,objet:a.objet,days,heure:a.dateLimite,statut:'Échéance des plis'});
      if(days<=5&&days>=0&&Number(a.cautionProvisoireMontant||0)>0&&!db.cautions.some(c=>c.type==='provisoire'&&c.lienId===a.id))
        appels.push({reference:a.reference,objet:a.objet,days,statut:'Caution provisoire à demander'});
      if(a.statut==='Gagné'&&!db.cautions.some(c=>c.type==='définitive'&&c.lienType==='Marché'&&db.chantiers.some(m=>m.id===c.lienId&&m.aoOrigine===a.id)))
        appels.push({reference:a.reference,objet:a.objet,statut:'Caution définitive manquante'});
    });
    db.cautions.forEach(c=>{
      if(c.statut==='Demandée'&&c.dateDemande&&now-Date.parse(c.dateDemande)>hours*3600000)
        cautions.push({reference:c.reference,type:c.type,montant:c.montant,banque:c.banque,statut:`Réception banque > ${hours} h`});
      if(c.type==='provisoire'&&['Perdu','Abandonné'].includes(db.appelsOffres.find(a=>a.id===c.lienId)?.statut)&&c.statut!=='Restituée')
        cautions.push({reference:c.reference,type:c.type,montant:c.montant,banque:c.banque,statut:'Caution provisoire à relancer'});
      const sourceAO=db.appelsOffres.find(a=>a.id===c.lienId);
      if(c.type==='provisoire'&&sourceAO&&Number(sourceAO.cautionProvisoireMontant||0)>0&&Math.abs(Number(c.montant||0)-Number(sourceAO.cautionProvisoireMontant))>0.01)
        cautions.push({reference:c.reference,type:c.type,montant:c.montant,banque:c.banque,statut:'Montant différent de la caution annoncée dans l’AO'});
      if(c.type==='provisoire'&&c.dateJugement&&now-Date.parse(c.dateJugement)>Number(db.parametres.delaiRestitutionJours||30)*86400000&&c.statut!=='Restituée')
        cautions.push({reference:c.reference,type:c.type,montant:c.montant,banque:c.banque,statut:'Caution provisoire à relancer après jugement'});
      const market=db.chantiers.find(m=>m.id===c.lienId);
      if(c.type==='retenue de garantie'&&market?.dateGarantieFin&&market.dateGarantieFin<=today&&c.statut!=='Restituée')
        cautions.push({reference:c.reference,type:c.type,montant:c.montant,banque:c.banque,statut:'Retenue de garantie à restituer'});
    });
    const threshold=Number(db.parametres.seuilCautions||0);
    if(threshold>0&&immobilized>threshold)cautions.push({reference:'Toutes banques',type:'Seuil',montant:immobilized,statut:`Seuil dépassé (${threshold} DH)`});
    if(!db.comptesBancaires.length)cautions.push({reference:'Compte bancaire',type:'RIB',statut:'Aucun compte bancaire enregistré'});
    db.comptesBancaires.forEach((account,i)=>{
      const rib=String(account.rib||'').replace(/\s/g,'');
      if(!/^\d{24}$/.test(rib))cautions.push({reference:account.intitule||account.banque,type:'RIB',statut:'RIB invalide'});
      if(db.comptesBancaires.slice(i+1).some(other=>String(other.rib||'').replace(/\s/g,'')===rib))cautions.push({reference:account.intitule||account.banque,type:'RIB',statut:'RIB en double'});
    });
    db.chantiers.forEach(m=>{
      const prices=db.bordereauPrix.filter(p=>p.chantier===m.id),situations=db.situations.filter(s=>s.chantier===m.id).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id-a.id),latest=situations[0];
      for(const price of prices){
        const done=Number((latest?.lignes||[]).find(l=>String(l.numero)===String(price.numero))?.quantite||0),planned=Number(price.quantite||0),ratio=planned?done/planned:0;
        if(ratio>=0.9)travaux.push({marche:m.nom,ligne:price.designation,avancement:Math.round(ratio*100),statut:ratio>=1?'Quantité prévue atteinte ou dépassée':'Alerte à 90 %'});
      }
      situations.filter(s=>s.statut==='Brouillon'&&s.date&&now-Date.parse(s.date)>7*86400000).forEach(s=>{
        const sig=s.signatures||{};
        if(!sig.bet?.nom||!sig.maitreOuvrage?.nom)travaux.push({marche:m.nom,reference:s.numero,statut:'Situation en attente des signatures BET / maître d’ouvrage'});
      });
      db.attachements.filter(a=>a.chantier===m.id&&!db.facturesMarche.some(f=>f.attachement===a.id)).forEach(a=>travaux.push({marche:m.nom,reference:a.numero,statut:'Attachement sans facture'}));
      db.facturesMarche.filter(f=>f.chantier===m.id&&!db.decomptesProvisoires.some(d=>d.chantier===m.id)).forEach(f=>travaux.push({marche:m.nom,reference:f.numero,statut:'Facture sans décompte'}));
      const invoiced=db.facturesMarche.filter(f=>f.chantier===m.id).reduce((s,f)=>s+Number(f.montantTTC||0),0);
      const amendments=db.avenants.filter(a=>a.chantier==m.id&&a.statut!=='Annulé').reduce((s,a)=>s+Number(a.montant||0),0);
      const contract=marketTTC(m)+amendments*(1+Number(m.tva??20)/100),budgetHT=marketHT(m)+amendments,plannedHT=prices.reduce((s,p)=>s+Number(p.quantite||0)*Number(p.puHT||0),0);
      if(contract>0&&invoiced>contract+0.01)travaux.push({marche:m.nom,statut:'Total facturé supérieur au montant TTC du marché'});
      if(budgetHT>0&&plannedHT>budgetHT+0.01)travaux.push({marche:m.nom,statut:`Bordereau (${plannedHT.toFixed(2)} DH HT) supérieur au montant du marché`});
      db.decomptesProvisoires.filter(d=>d.chantier===m.id&&d.statut==='Validée'&&d.date&&now-Date.parse(d.date)>Number(db.parametres.delaiEncaissementJours||30)*86400000&&!db.encaissements.some(e=>e.decompte===d.numero)).forEach(d=>travaux.push({marche:m.nom,reference:d.numero,statut:'Décompte sans encaissement après le délai prévu'}));
      if(m.statut==='Clôturé'&&db.cautions.some(c=>c.lienType==='Marché'&&c.lienId===m.id&&c.statut!=='Restituée'))travaux.push({marche:m.nom,statut:'Marché clôturé avec des cautions non restituées'});
    });
  }
  if(user.role==='chefChantier'){
    db.chantiers.forEach(m=>{const prices=db.bordereauPrix.filter(p=>p.chantier===m.id),latest=db.situations.filter(s=>s.chantier===m.id).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id-a.id)[0];for(const p of prices){const ratio=Number((latest?.lignes||[]).find(l=>String(l.numero)===String(p.numero))?.quantite||0)/(Number(p.quantite)||1);if(ratio>=.9)travaux.push({marche:m.nom,ligne:p.designation,avancement:Math.round(ratio*100),statut:ratio>=1?'Quantité prévue atteinte ou dépassée':'Alerte à 90 %'})}});
  }
  return{stock,factures,marches,appels,cautions,travaux};
}
const mv=(a,d,q)=>{const k=a+':'+d;db.stock[k]=Math.round(((db.stock[k]||0)+q)*1e4)/1e4};
const tot=a=>Object.entries(db.stock).filter(([k])=>k.split(':')[0]==a).reduce((s,[,v])=>s+v,0);
const qm=l=>{const a=art(l.art);return l.kg&&a.kgm?l.qte/a.kgm:+l.qte};
const pm=l=>{const a=art(l.art);return l.kg&&a.kgm?l.pu*a.kgm:+l.pu};
const avg=(a,q,p)=>{const A=art(a),t=Math.max(tot(a),0);A.prix=Math.round(((A.prix||0)*t+p*q)/(t+q)*100)/100};
const out=(a,d,q)=>{if((db.stock[a+':'+d]||0)<q-1e-9)throw new Error('Stock insuffisant : '+art(a).nom);mv(a,d,-q)};
const numeric=(value,min=0)=>Number.isFinite(Number(value))&&Number(value)>=min;
const importCost=d=>{
  const fob=(d.paiements||[]).reduce((s,p)=>s+Number(p.montant)*Number(p.taux)+Number(p.frais||0),0);
  const paidCurrency=(d.paiements||[]).reduce((s,p)=>s+Number(p.montant),0);
  const weightedRate=paidCurrency?(d.paiements||[]).reduce((s,p)=>s+Number(p.montant)*Number(p.taux),0)/paidCurrency:0;
  const freight=Number(d.fret.montant)*(d.fret.devise==='MAD'?1:Number(d.fret.taux));
  const approach=freight+Number(d.transport.montant)+Number(d.douane.di)+Number(d.douane.tpi)+
    Number(d.transitaire.honoraires)+Number(d.transitaire.magasinage)+Number(d.transitaire.surestaries)+
    Number(d.transitaire.visite)+Number(d.transitaire.autres);
  return{fob,paidCurrency,weightedRate,approach,total:fob+approach,coefficient:fob?(fob+approach)/fob:0};
};
const importError=d=>{
  const text=(v,max=240)=>typeof v==='string'&&v.length<=max;
  if((d.reference!==undefined&&!text(d.reference,40))||!text(d.incoterm,40)||!text(d.devise,8))return'Informations générales invalides';
  if(!text(d.conteneurs||'',240)||!text(d.bl||'',120))return'Références d’expédition invalides';
  if(!db.fournisseurs.some(x=>x.id===Number(d.fournisseur)))return'Sélectionnez un fournisseur valide';
  if(!db.depots.some(x=>x.id===Number(d.depot)))return'Sélectionnez un dépôt valide';
  for(const key of ['etd','eta'])if(d[key]&&!validDate(d[key]))return'Date d’embarquement ou d’arrivée invalide';
  if(!Array.isArray(d.paiements)||d.paiements.length>20||d.paiements.some(p=>!p||typeof p!=='object'||!numeric(p.montant)||!numeric(p.taux,0.000001)||!numeric(p.frais)||!text(p.date||'',10)||!text(p.reference||'',120)||p.date&&!validDate(p.date)))return'Données de paiement invalides';
  if(!d.fret||!['MAD',d.devise,'USD','EUR','RMB'].includes(d.fret.devise)||!numeric(d.fret.montant)||!numeric(d.fret.taux,0.000001)||!text(d.fret.prestataire||'',160))return'Données de fret invalides';
  if(!d.transport||!numeric(d.transport.montant)||!text(d.transport.transporteur||'',160)||!text(d.transport.matricule||'',80)||!text(d.transport.bonLivraison||'',120)||d.transport.dateArrivee&&!validDate(d.transport.dateArrivee))return'Données de transport invalides';
  if(!d.douane||!['di','tpi','tva'].every(k=>numeric(d.douane[k]))||!text(d.douane.dum||'',80)||!text(d.douane.origine||'',120)||!text(d.douane.quittance||'',120))return'Données douanières invalides';
  if(!d.transitaire||!['honoraires','magasinage','surestaries','visite','autres'].every(k=>numeric(d.transitaire[k]))||!text(d.transitaire.reference||'',120))return'Données de frais transitaire invalides';
  if(!Array.isArray(d.articles)||d.articles.length>500||d.articles.some(l=>!l||typeof l!=='object'||!db.articles.some(a=>a.id===Number(l.art))||!numeric(l.qte)||!numeric(l.pu)||!text(l.reference||'',120)))return'Lignes d’articles invalides';
  if(!d.pieces||!['proforma','swift','fret','packing','transport','douane','transitaire'].every(k=>text(d.pieces[k]||'',160)))return'Références des pièces justificatives invalides';
  return'';
};
const xlsxText=value=>String(value??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const xlsxCell=(value,style)=>({_value:value,_style:style});
function xlsxColumn(n){let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out}
function xlsxSheet(rows,headers,widths){
  const maxCol=Math.max(1,...rows.map(r=>r.length)),lastCell=xlsxColumn(maxCol-1)+rows.length;
  const cols=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
  const data=rows.map((row,ri)=>`<row r="${ri+1}">${row.map((raw,ci)=>{
    if(raw===null||raw===undefined||raw==='')return'';
    const ref=xlsxColumn(ci)+String(ri+1),wrapped=raw&&typeof raw==='object'&&Object.hasOwn(raw,'_value'),value=wrapped?raw._value:raw,style=wrapped?raw._style:headers.includes(ri+1)?2:0;
    if(typeof value==='number'&&Number.isFinite(value))return`<c r="${ref}"${style?` s="${style}"`:''}><v>${value}</v></c>`;
    return`<c r="${ref}" t="inlineStr"${style?` s="${style}"`:''}><is><t xml:space="preserve">${xlsxText(value)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastCell}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>${data}</sheetData><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`;
}
function makeXlsx(files){
  const table=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
  const crc32=b=>{let c=0xffffffff;for(const byte of b)c=table[(c^byte)&255]^(c>>>8);return(c^0xffffffff)>>>0};
  const local=[],central=[];let offset=0;
  for(const[name,content]of files){
    const filename=Buffer.from(name),raw=Buffer.from(content,'utf8'),compressed=zlib.deflateRawSync(raw),crc=crc32(raw),header=Buffer.alloc(30),directory=Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(8,8);header.writeUInt32LE(crc,14);header.writeUInt32LE(compressed.length,18);header.writeUInt32LE(raw.length,22);header.writeUInt16LE(filename.length,26);
    directory.writeUInt32LE(0x02014b50,0);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(8,10);directory.writeUInt32LE(crc,16);directory.writeUInt32LE(compressed.length,20);directory.writeUInt32LE(raw.length,24);directory.writeUInt16LE(filename.length,28);directory.writeUInt32LE(offset,42);
    local.push(header,filename,compressed);central.push(directory,filename);offset+=header.length+filename.length+compressed.length;
  }
  const centralBuffer=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(centralBuffer.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,centralBuffer,end]);
}
function importationWorkbook(d){
  const totals=importCost(d),supplier=db.fournisseurs.find(x=>x.id==d.fournisseur)?.nom||'—',depot=db.depots.find(x=>x.id==d.depot)?.nom||'—',currency=d.devise||'—';
  const percent=value=>xlsxCell(totals.total?value/totals.total:0,5),amount=value=>xlsxCell(Number(value)||0,3),quantity=value=>xlsxCell(Number(value)||0,4);
  const costs=[
    ...(d.paiements||[]).map((p,i)=>({name:`Achat marchandise FOB — tranche ${i+1}`,amount:p.montant,currency,taux:p.taux,frais:p.frais,total:Number(p.montant)*Number(p.taux)+Number(p.frais||0)})),
    {name:'Fret international',amount:d.fret.montant,currency:d.fret.devise,taux:d.fret.devise==='MAD'?1:d.fret.taux,total:Number(d.fret.montant)*(d.fret.devise==='MAD'?1:Number(d.fret.taux))},
    {name:'Transport routier',amount:d.transport.montant,currency:'MAD',taux:1,total:Number(d.transport.montant)},
    {name:'Droits d’importation (DI)',amount:d.douane.di,currency:'MAD',taux:1,total:Number(d.douane.di)},
    {name:'Taxe parafiscale (TPI)',amount:d.douane.tpi,currency:'MAD',taux:1,total:Number(d.douane.tpi)},
    ...[['Honoraires transitaire','honoraires'],['Magasinage','magasinage'],['Surestaries','surestaries'],['Visite / scan / contrôle','visite'],['Autres frais portuaires','autres']].map(([name,key])=>({name,amount:d.transitaire[key],currency:'MAD',taux:1,total:Number(d.transitaire[key])}))
  ];
  const sheet1=[
    [xlsxCell('RAPPORT DU DOSSIER D’IMPORTATION',1)],
    ['N° dossier',d.reference,'Statut',d.statut],
    ['Fournisseur',supplier,'Incoterm',d.incoterm],
    ['Devise marchandise',currency,'Dépôt de réception',depot],
    ['Embarquement (ETD)',d.etd||'—','Arrivée (ETA)',d.eta||'—'],
    ['DUM',d.douane.dum||'—','Conteneur(s)',d.conteneurs||'—'],
    ['Bill of Lading (BL)',d.bl||'—','Clôture',d.cloture||'—'],
    [],
    ['Poste de charge','Montant saisi','Devise','Taux (DH)','SWIFT / frais (DH)','Montant total (DH)','Part du coût global'],
    ...costs.map(c=>[c.name,amount(c.amount),c.currency,amount(c.taux),amount(c.frais),amount(c.total),percent(c.total)]),
    ['TVA à l’importation — récupérable',amount(d.douane.tva),'MAD',1,0,amount(d.douane.tva),'Exclue du coût de revient'],
    ['COÛT GLOBAL RENDU USINE','','','','',amount(totals.total),percent(totals.total)],
    [],
    ['INDICATEURS DE SYNTHÈSE'],
    ['Total achat FOB converti (MAD)',amount(totals.fob)],
    ['Total frais d’approche hors TVA (MAD)',amount(totals.approach)],
    ['Coût de revient global rendu usine (MAD)',amount(totals.total)],
    ['Coefficient multiplicateur d’approche',xlsxCell(totals.coefficient,4)],
    ['Taux de change moyen pondéré (MAD)',xlsxCell(totals.weightedRate,4)],
    ['TVA importation récupérable (MAD)',amount(d.douane.tva)],
    ['Règle de calcul','Coût unitaire = Prix FOB unitaire × taux moyen pondéré × coefficient d’approche']
  ];
  const products=(d.articles||[]).map(l=>{
    const product=db.articles.find(x=>x.id==l.art)||{},unit=Math.round(Number(l.pu)*totals.weightedRate*totals.coefficient*100)/100;
    return[l.reference||'',product.nom||'Article',quantity(l.qte),product.unite||'',amount(l.pu),amount(Number(l.qte)*Number(l.pu)),amount(unit),amount(unit*Number(l.qte))];
  });
  const sheet2=[
    [xlsxCell('ARTICLES IMPORTÉS — COÛT DE REVIENT UNITAIRE',1)],
    ['Dossier',d.reference,'Fournisseur',supplier,'Devise',currency],
    ['Taux moyen pondéré (MAD)',xlsxCell(totals.weightedRate,4),'Coefficient d’approche',xlsxCell(totals.coefficient,4)],
    [],
    ['Référence','Désignation','Quantité','Unité',`Prix unitaire FOB (${currency})`,`Total FOB (${currency})`,'Coût de revient unitaire (MAD)','Valeur totale estimée (MAD)'],
    ...products,
    ['TOTAL ARTICLES','',quantity((d.articles||[]).reduce((s,l)=>s+Number(l.qte||0),0)),'','',amount((d.articles||[]).reduce((s,l)=>s+Number(l.qte||0)*Number(l.pu||0),0)),'',amount(products.reduce((s,row)=>s+
