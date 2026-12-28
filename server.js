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
const save = () => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 1)); fs.renameSync(FILE + '.tmp', FILE); sauve(); };
function sauve() { const d = path.join(path.dirname(FILE), 'sauvegardes'); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(FILE, path.join(d, 'data-' + new Date().toISOString().slice(0, 10) + '.json')); }
setInterval(sauve, 24 * 60 * 60 * 1000).unref();
['documents','nomenclatures','chantiers','decomptes','paiements','importations','journal'].forEach(k=>db[k]=db[k]||[]);db.stock=db.stock||{};
['avenants','couts','phases','echeanciers'].forEach(k=>db[k]=db[k]||[]);db.stock=db.stock||{};
['appelsOffres','comptesBancaires','cautions','bordereauPrix','situations','attachements','facturesMarche','decomptesProvisoires','encaissements'].forEach(k=>db[k]=db[k]||[]);
['sousTraitants','tresorerieMvt'].forEach(k=>db[k]=db[k]||[]);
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
  encaissements:['chantier','numero','date','montant','mode','decompte','reference','statut'],
  sousTraitants:['nom','specialite','tel','ville','ice','tarif','notes'],
  tresorerieMvt:['numero','date','sens','categorie','sousTraitant','chantier','beneficiaire','montant','mode','compteBancaire','reference','statutFacture','refFacture','motif','statut']
});
const marketCollections=['appelsOffres','comptesBancaires','cautions','bordereauPrix','situations','attachements','facturesMarche','decomptesProvisoires','encaissements'];
const marketDocuments=['decomptes','paiements','situations','attachements','facturesMarche','decomptesProvisoires','encaissements'];
Object.assign(P.patron,{avenants:'rw',couts:'rw',phases:'rw',echeanciers:'rw'});
Object.assign(P.comptable,{avenants:'rw',couts:'rw',phases:'rw',echeanciers:'rw'});
Object.assign(P.patron,{importations:'rw'});
Object.assign(P.comptable,{importations:'rw'});
Object.assign(P.patron,{sousTraitants:'rw',tresorerieMvt:'rw'});
Object.assign(P.comptable,{sousTraitants:'rw',tresorerieMvt:'rw'});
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
const nextTrNumber=()=>{
  const year=new Date().getFullYear();
  const used=db.tresorerieMvt.map(x=>Number(String(x.numero||'').match(/(\d+)$/)?.[1]||0));
  return`TR-${year}-${String(Math.max(0,...used)+1).padStart(4,'0')}`;
};
const audit=(user,action,collection,record,fields=[],note='')=>{
  db.journal.push({id:++db.seq,date:new Date().toISOString(),user:user.nom,role:user.role,action,collection,
    recordId:record?.id,reference:record?.num||record?.numero||record?.ref||record?.nom||`#${record?.id}`,fields:[...new Set(fields)],note});
};
function alertes(user){
  const today=new Date().toISOString().slice(0,10);
  const stock=db.articles.flatMap(a=>{
    const minimum=Number(a.stockMin||0),available=Object.entries(db.stock).filter(([key])=>key.startsWith(a.id+':')).reduce((s,[,q])=>s+Number(q||0),0);
    return minimum>0&&available<=minimum?[{article:a.nom,available,minimum}]:[];
  });
  let factures=[],marches=[],appels=[],cautions=[],travaux=[],tresorerie=[];
  if(['patron','comptable','secretariat'].includes(user.role)){
    factures=db.documents.filter(d=>['facture','facture_f'].includes(d.type)&&d.statut==='validé'&&d.echeance&&d.echeance<today)
      .map(d=>{
        const total=totalFacture(d),solde=Math.max(0,total-Number(d.regle||0)),tier=db[d.type==='facture'?'clients':'fournisseurs'].find(x=>x.id==d.tiers);
        return{num:d.num,type:d.type,echeance:d.echeance,tier:tier?.nom||'—',solde};
      }).filter(d=>d.solde>0.009);
    // Même règle que l'interface : factures validées et encaissements.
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
    db.tresorerieMvt.filter(x=>x.statut!=='Annulé').forEach(x=>{
      const who=x.sousTraitant?db.sousTraitants.find(s=>s.id==x.sousTraitant)?.nom||x.beneficiaire||'Sous-traitant':x.beneficiaire||x.categorie||'Trésorerie';
      if(x.statut==='Prévu'&&x.date&&x.date<today)
        tresorerie.push({numero:x.numero,beneficiaire:who,date:x.date,montant:Number(x.montant||0),statut:'Paiement prévu échu'});
      if(x.statutFacture==='À régulariser')
        tresorerie.push({numero:x.numero,beneficiaire:who,date:x.date,montant:Number(x.montant||0),statut:'Facture sous-traitant à régulariser'});
    });
  }
  if(user.role==='chefChantier'){
    db.chantiers.forEach(m=>{const prices=db.bordereauPrix.filter(p=>p.chantier===m.id),latest=db.situations.filter(s=>s.chantier===m.id).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id-a.id)[0];for(const p of prices){const ratio=Number((latest?.lignes||[]).find(l=>String(l.numero)===String(p.numero))?.quantite||0)/(Number(p.quantite)||1);if(ratio>=.9)travaux.push({marche:m.nom,ligne:p.designation,avancement:Math.round(ratio*100),statut:ratio>=1?'Quantité prévue atteinte ou dépassée':'Alerte à 90 %'})}});
  }
  return{stock,factures,marches,appels,cautions,travaux,tresorerie};
}
const mv=(a,d,q)=>{const k=a+':'+d;db.stock[k]=Math.round(((db.stock[k]||0)+q)*1e4)/1e4};
const tot=a=>Object.entries(db.stock).filter(([k])=>k.split(':')[0]==a).reduce((s,[,v])=>s+v,0);
const qm=l=>{const a=art(l.art);return l.kg&&a.kgm?l.qte/a.kgm:+l.qte};      // tôle achetée au kilo -> mètres
const pm=l=>{const a=art(l.art);return l.kg&&a.kgm?l.pu*a.kgm:+l.pu};
const avg=(a,q,p)=>{const A=art(a),t=Math.max(tot(a),0);A.prix=Math.round(((A.prix||0)*t+p*q)/(t+q)*100)/100}; // prix moyen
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
    ['TOTAL ARTICLES','',quantity((d.articles||[]).reduce((s,l)=>s+Number(l.qte||0),0)),'','',amount((d.articles||[]).reduce((s,l)=>s+Number(l.qte||0)*Number(l.pu||0),0)),'',amount(products.reduce((s,row)=>s+Number(row[7]?._value||0),0))]
  ];
  const refs=Object.entries(d.pieces||{}).filter(([,v])=>v).map(([k,v])=>[k,v]);
  sheet1.push([],['PIÈCES JUSTIFICATIVES'],['Pièce','Référence'],...refs);
  const files=[
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Dossier" sheetId="1" r:id="rId1"/><sheet name="Articles" sheetId="2" r:id="rId2"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0.0000"/><numFmt numFmtId="166" formatCode="0.00%"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="15"/><color rgb="FF292B2E"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF292B2E"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>'],
    ['xl/worksheets/sheet1.xml',xlsxSheet(sheet1,[9,15], [38,22,18,18,22,22,24])],
    ['xl/worksheets/sheet2.xml',xlsxSheet(sheet2,[5], [20,36,14,14,22,22,28,28])]
  ];
  return makeXlsx(files);
}
function action({id,a}){
  const d=db.documents.find(x=>x.id===id);if(!d)throw new Error('Document introuvable');
  if(a==='valider'){
    if(d.statut!=='brouillon')throw new Error('Document déjà validé');
    if(['facture','facture_f'].includes(d.type)&&!validDate(d.echeance))throw new Error('Renseignez une date d’échéance valide');
    if(['facture','facture_f'].includes(d.type)&&Number(d.regle||0)>totalFacture(d)+0.009)throw new Error('Le montant réglé dépasse le total de la facture');
    const L=d.lignes||[];
    if(['br','bl','transfert'].includes(d.type)&&!d.depot)throw new Error('Choisissez un dépôt');
    if(d.type==='transfert'&&(!d.depot2||d.depot2==d.depot))throw new Error('Choisissez deux dépôts différents');
    if(d.type==='br')L.forEach(l=>{avg(l.art,qm(l),pm(l));mv(l.art,d.depot,qm(l))});
    else if(d.type==='bl')L.forEach(l=>out(l.art,d.depot,qm(l)));
    else if(d.type==='transfert')L.forEach(l=>{out(l.art,d.depot,qm(l));mv(l.art,d.depot2,qm(l))});
    else if(d.type==='bf'){ // composants pris au Magasin Principale (1), article fini -> Produits finis (3)
      const n=db.nomenclatures.find(x=>x.art==d.art);if(!n)throw new Error('Aucune nomenclature pour cet article');
      let c=(+n.frais||0)*d.qte+(+d.frais||0);
      n.lignes.forEach(l=>{out(l.art,1,l.qte*d.qte);c+=(art(l.art).prix||0)*l.qte*d.qte});
      avg(d.art,d.qte,c/d.qte);mv(d.art,3,+d.qte);
    }
    d.statut='validé';return {};
  }
  const N={bc:'br',devis:'bl',bl:'facture',br:'facture_f'}[d.type];
  if(a!=='suivant'||!N||d.statut==='transformé')throw new Error('Action impossible');
  if(['br','bl'].includes(d.type)&&d.statut!=='validé')throw new Error('Validez le document avant de passer à la suite');
  const n={...d,id:++db.seq,type:N,num:num(N),statut:'brouillon',reference:d.num};delete n.ref;db.documents.push(n);d.statut='transformé';return {id:n.id};
}
const ROLEDOC = { atelier: ['bf', 'transfert'], magasinier: ['bc', 'br', 'bl', 'transfert', 'bf'] };
const okType = (role, t) => !ROLEDOC[role] || ROLEDOC[role].includes(t);
const sessions = new Map();
const send = (res, code, obj, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...h }); res.end(JSON.stringify(obj)); };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  let body = '';
  req.on('data', c => { body += c; if (body.length > 1e6) req.destroy(); });
  req.on('end', () => {
    let data = {}; try { data = body ? JSON.parse(body) : {}; } catch { return send(res, 400, { erreur: 'Données invalides' }); }
    const tok = (/sid=(\w+)/.exec(req.headers.cookie || '') || [])[1];
    const user = sessions.get(tok);
    const parts = url.pathname.split('/').filter(Boolean); // api/xxx

    if (parts[1] === 'login' && req.method === 'POST') {
      const u = db.users.find(x => x.login === data.login);
      if (!u || !verif(String(data.pass || ''), u.pass)) return send(res, 401, { erreur: 'Identifiant ou mot de passe incorrect' });
      const t = crypto.randomBytes(24).toString('hex'); sessions.set(t, u);
      return send(res, 200, { nom: u.nom, role: u.role, droits: P[u.role] }, { 'Set-Cookie': `sid=${t}; HttpOnly; SameSite=Strict; Path=/` });
    }
    if (!user) return send(res, 401, { erreur: 'Connexion requise' });
    if (parts[1] === 'me') return send(res, 200, { nom: user.nom, role: user.role, droits: P[user.role] });
    if (parts[1] === 'logout') { sessions.delete(tok); return send(res, 200, {}); }
    if(parts[1]==='marche'&&parts[2]==='deverrouiller'&&req.method==='POST'){
      if(user.role!=='patron')return send(res,403,{erreur:'Seul le patron peut déverrouiller un document'});
      const coll=String(data.collection||''),record=(marketDocuments.includes(coll)?db[coll]:[]).find(x=>x.id===Number(data.id));
      if(!record)return send(res,404,{erreur:'Document introuvable'});
      if(!['signée','validée','validé','clôturée','clôturé'].includes(String(record.statut||'').toLowerCase()))return send(res,400,{erreur:'Ce document n’est pas verrouillé'});
      record.statut='Brouillon';audit(user,'déverrouillage',coll,record,['statut'],'Déverrouillage explicite par le patron');
      save();return send(res,200,{ok:true});
    }
    if(parts[1]==='marche'&&parts[2]==='valider'&&req.method==='POST'){
      const coll=String(data.collection||''),record=(marketDocuments.includes(coll)?db[coll]:[]).find(x=>x.id===Number(data.id));
      if(!marketDocuments.includes(coll)||P[user.role]?.[coll]!=='rw'||user.role==='chefChantier'&&coll==='situations')return send(res,403,{erreur:'Vous n’êtes pas autorisé à valider ce document'});
      if(!record)return send(res,404,{erreur:'Document introuvable'});
      if(record.statut!=='Brouillon')return send(res,400,{erreur:'Seul un brouillon peut être validé'});
      if(coll==='situations'){
        const signatures=record.signatures||{},required=['entreprise','bet','maitreOuvrage'];
        if(required.some(k=>!String(signatures[k]?.nom||'').trim()||!validDate(signatures[k]?.date)))
          return send(res,400,{erreur:'Renseignez le nom et la date des trois signatures avant validation'});
      }
      record.statut=coll==='situations'?'Signée':'Validée';audit(user,'validation',coll,record,['statut']);
      save();return send(res,200,{ok:true});
    }
    if(parts[1]==='marche'&&parts[2]==='generer'&&req.method==='POST'){
      const target=data.type==='attachements'?'attachements':data.type==='facturesMarche'?'facturesMarche':null;
      if(!target||P[user.role]?.[target]!=='rw')return send(res,403,{erreur:'Accès refusé'});
      const sourceColl=target==='attachements'?'situations':'attachements',source=db[sourceColl].find(x=>x.id===Number(data.sourceId));
      if(!source)return send(res,404,{erreur:'Document source introuvable'});
      const market=db.chantiers.find(x=>x.id===source.chantier);
      if(!market)return send(res,400,{erreur:'Marché associé introuvable'});
      const duplicate=db[target].some(x=>x[sourceColl=== 'situations'?'situation':'attachement']===source.id);
      if(duplicate)return send(res,400,{erreur:'Un document a déjà été généré depuis cette source'});
      const date=new Date().toISOString().slice(0,10),number=nextMarketNumber(target,market.id,target==='attachements'?'ATT':'FAC');
      let record;
      if(target==='attachements'){
        record={id:++db.seq,chantier:market.id,numero:number,situation:source.id,date,statut:'Brouillon',
          lignes:(source.lignes||[]).map(l=>({...l,quantite:Number(l.quantite||0),total:Number(l.quantite||0)}))};
      }else{
        const priceRows=db.bordereauPrix.filter(x=>x.chantier===market.id),sourceLines=source.lignes||[];
        const missing=sourceLines.find(l=>!priceRows.some(x=>String(x.numero)===String(l.numero)));
        if(missing)return send(res,400,{erreur:`Prix ${missing.numero} introuvable dans le bordereau du marché`});
        // La situation est cumulative : on ne facture que ce qui ne l'a pas déjà été.
        const billedLines=db.facturesMarche.filter(x=>x.chantier===market.id).flatMap(x=>x.lignes||[]);
        const lines=sourceLines.map(l=>{
          const price=priceRows.find(x=>String(x.numero)===String(l.numero)),puHT=Number(price.puHT||0),quantiteCumul=Number(l.quantite||0),
            quantiteAnterieure=billedLines.filter(x=>String(x.numero)===String(l.numero)).reduce((s,x)=>s+Number(x.quantite||0),0),
            quantite=Math.round((quantiteCumul-quantiteAnterieure)*1e4)/1e4;
          return{numero:price.numero,designation:price.designation,unite:price.unite,quantite,quantiteCumul,quantiteAnterieure,puHT,totalHT:Math.round(quantite*puHT*100)/100};
        }).filter(l=>l.quantite!==0);
        const montantHT=lines.reduce((s,l)=>s+l.totalHT,0),tva=Number(market.tva??db.parametres?.tva??20),montantTVA=Math.round(montantHT*tva)/100,montantTTC=Math.round((montantHT+montantTVA)*100)/100;
        if(!(montantHT>0))return send(res,400,{erreur:'Rien de nouveau à facturer : ces quantités figurent déjà sur les factures précédentes'});
        record={id:++db.seq,chantier:market.id,numero:number,date,ville:'Agadir',client:market.maitreOuvrage||market.nom,ice:market.ice||'',objet:market.objet||market.nom,
          attachement:source.id,lignes:lines,montantHT:Math.round(montantHT*100)/100,tva:montantTVA,tauxTVA:tva,montantTTC,statut:'Brouillon'};
      }
      db[target].push(record);audit(user,'génération',target,record,['document lié'],`Généré depuis ${source.numero}`);
      save();return send(res,200,{id:record.id,numero:record.numero});
    }
    if (parts[1] === 'backup' && req.method === 'GET') {
      if (user.role !== 'patron') return send(res, 403, { erreur: 'Accès réservé au patron' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="forage-zohour-' + new Date().toISOString().slice(0, 10) + '.json"'
      });
      return res.end(JSON.stringify(db, null, 2));
    }
    if(parts[1]==='journal'){
      if(user.role!=='patron')return send(res,403,{erreur:'Accès réservé au patron'});
      if(req.method!=='GET')return send(res,405,{erreur:'Méthode non autorisée'});
      return send(res,200,db.journal.slice(-1000).reverse());
    }
    if(parts[1]==='alertes'){
      if(!P[user.role]?.alertes)return send(res,403,{erreur:'Accès refusé'});
      if(req.method!=='GET')return send(res,405,{erreur:'Méthode non autorisée'});
      return send(res,200,alertes(user));
    }
    if (parts[1] === 'parametres') {
      if (req.method === 'GET') {
        const settings = { ...db.parametres };
        if (!['patron','comptable'].includes(user.role)) { delete settings.banque; delete settings.rib; }
        return send(res, 200, settings);
      }
      if (user.role !== 'patron') return send(res, 403, { erreur: 'Accès réservé au patron' });
      if (req.method !== 'POST') return send(res, 405, { erreur: 'Méthode non autorisée' });
      const fields = ['nom','adresse','ville','tel','email','ice','if','rc','patente','banque','rib','conditions'];
      const next = { ...db.parametres };
      for (const field of fields) if (data[field] !== undefined) {
        if (typeof data[field] !== 'string' || data[field].length > (field === 'conditions' ? 1000 : 240))
          return send(res, 400, { erreur: 'Valeur invalide pour : ' + field });
        next[field] = data[field].trim();
      }
      for(const field of ['tva','tauxCautionDefinitive','seuilCautions','delaiCautionHeures','delaiRestitutionJours','delaiEncaissementJours'])if(data[field]!==undefined){
        const n=Number(data[field]),max=field==='seuilCautions'?1e12:field==='tva'||field==='tauxCautionDefinitive'?100:3650;
        if(!Number.isFinite(n)||n<0||n>max)return send(res,400,{erreur:`Valeur invalide pour ${field}`});
        next[field]=n;
      }
      if (data.logo !== undefined) {
        if (typeof data.logo !== 'string' || data.logo.length > 420000 ||
            (data.logo && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(data.logo)))
          return send(res, 400, { erreur: 'Logo invalide (PNG, JPEG ou WebP, 300 Ko maximum)' });
        next.logo = data.logo;
      }
      if (!next.nom || !next.nom.trim()) return send(res, 400, { erreur: 'La raison sociale est obligatoire' });
      db.parametres = next; save(); return send(res, 200, { ok: true });
    }

    if (parts[1] === 'action' && req.method === 'POST') {
      if ((P[user.role] || {}).documents !== 'rw') return send(res, 403, { erreur: 'Accès refusé' });
      const dd = db.documents.find(x => x.id === data.id); if (dd && !okType(user.role, dd.type)) return send(res, 403, { erreur: 'Accès refusé' });
      if(data.a==='regler'){
        if(!dd||!['facture','facture_f'].includes(dd.type)||dd.statut!=='validé')return send(res,400,{erreur:'Seule une facture validée peut recevoir un règlement'});
        const montant=Number(data.montant),solde=totalFacture(dd)-Number(dd.regle||0);
        if(!Number.isFinite(montant)||montant<=0||montant>solde+0.009)return send(res,400,{erreur:'Le montant doit être positif et ne pas dépasser le solde de la facture'});
        dd.regle=Math.round((Number(dd.regle||0)+montant)*100)/100;
        audit(user,'règlement','documents',dd,['regle'],`Règlement reçu : ${montant.toFixed(2)} DH`);
        save();return send(res,200,{ok:true,regle:dd.regle,solde:Math.max(0,totalFacture(dd)-dd.regle)});
      }
      if(data.a==='echeance'){
        if(!dd||!['facture','facture_f'].includes(dd.type)||dd.statut!=='validé')return send(res,400,{erreur:'Seule une facture validée peut modifier son échéance'});
        if(!validDate(data.echeance))return send(res,400,{erreur:'Date d’échéance invalide'});
        dd.echeance=data.echeance;audit(user,'modification échéance','documents',dd,['echeance']);
        save();return send(res,200,{ok:true,echeance:dd.echeance});
      }
      const stockBefore=JSON.stringify(db.stock);
      try {
        const m=action(data),stockChanged=stockBefore!==JSON.stringify(db.stock);
        audit(user,data.a==='valider'?'validation':'transformation','documents',dd,
          ['statut',...(stockChanged?['stock']:[]),...(m.id?['document lié']:[])],
          data.a==='valider'&&stockChanged?'Validation avec mouvement de stock':'');
        save();return send(res,200,m);
      } catch (x) { return send(res, 400, { erreur: x.message }); }
    }
    if(parts[1]==='importations'){
      if(!(P[user.role]||{}).importations)return send(res,403,{erreur:'Accès refusé'});
      if(parts[2]==='export.xlsx'&&req.method==='GET'){
        const dossier=db.importations.find(x=>x.id===Number(url.searchParams.get('id')));
        if(!dossier)return send(res,404,{erreur:'Dossier d’importation introuvable'});
        const filename=(dossier.reference||'importation').replace(/[^A-Za-z0-9_-]/g,'_')+'.xlsx';
        res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="${filename}"`});
        return res.end(importationWorkbook(dossier));
      }
      if(parts[2]==='cloturer'&&req.method==='POST'){
        const dossier=db.importations.find(x=>x.id===Number(data.id));
        if(!dossier)return send(res,404,{erreur:'Dossier d’importation introuvable'});
        if(dossier.statut!=='Brouillon')return send(res,400,{erreur:'Ce dossier est déjà clôturé'});
        const invalid=importError(dossier);
        if(invalid)return send(res,400,{erreur:invalid});
        if(!dossier.articles.length||!dossier.paiements.length)return send(res,400,{erreur:'Ajoutez au moins un paiement et un article avant la clôture'});
        if(dossier.paiements.some(p=>Number(p.montant)<=0||!validDate(p.date))||dossier.articles.some(l=>Number(l.qte)<=0||Number(l.pu)<=0))
          return send(res,400,{erreur:'Les paiements, quantités et prix FOB doivent être supérieurs à zéro'});
        if(new Set(dossier.articles.map(l=>Number(l.art))).size!==dossier.articles.length)
          return send(res,400,{erreur:'Un article ne peut apparaître qu’une seule fois dans le dossier'});
        const costs=importCost(dossier);
        const articleFob=dossier.articles.reduce((s,l)=>s+Number(l.qte)*Number(l.pu),0);
        if(Math.abs(articleFob-costs.paidCurrency)>0.02)
          return send(res,400,{erreur:'Le total FOB des articles doit correspondre au montant total des tranches payées'});
        if(!Number.isFinite(costs.total)||!Number.isFinite(costs.coefficient)||costs.fob<=0||costs.total<=0)
          return send(res,400,{erreur:'Le coût de revient ne peut pas être calculé avec ces montants'});
        for(const line of dossier.articles){
          const landedUnit=Math.round(Number(line.pu)*costs.weightedRate*costs.coefficient*100)/100;
          avg(Number(line.art),Number(line.qte),landedUnit);
          mv(Number(line.art),Number(dossier.depot),Number(line.qte));
        }
        Object.assign(dossier,{statut:'Clôturé',cloture:new Date().toISOString(),totalFobMad:Math.round(costs.fob*100)/100,
          fraisApproche:Math.round(costs.approach*100)/100,coutGlobal:Math.round(costs.total*100)/100,
          tauxMoyen:Math.round(costs.weightedRate*10000)/10000,coefficient:Math.round(costs.coefficient*10000)/10000});
        audit(user,'clôture','importations',dossier,['statut','stock','prix'],`Coût rendu usine : ${dossier.coutGlobal.toFixed(2)} DH ; coefficient : ${dossier.coefficient}`);
        save();return send(res,200,{ok:true,coutGlobal:dossier.coutGlobal,coefficient:dossier.coefficient});
      }
      if(req.method==='GET')return send(res,200,db.importations.slice().reverse());
      if(req.method==='POST'){
        const dossier=data.id&&db.importations.find(x=>x.id===Number(data.id));
        if(data.id&&!dossier)return send(res,404,{erreur:'Dossier d’importation introuvable'});
        if(dossier&&dossier.statut!=='Brouillon')return send(res,400,{erreur:'Un dossier clôturé ne peut plus être modifié'});
        const invalid=importError(data);
        if(invalid)return send(res,400,{erreur:invalid});
        const fields=['fournisseur','incoterm','devise','etd','eta','conteneurs','bl','depot','paiements','fret','transport','douane','transitaire','articles','pieces'];
        const clean=Object.fromEntries(fields.filter(k=>data[k]!==undefined).map(k=>[k,data[k]]));
        const record={...(dossier||{}),...clean,id:dossier?.id||++db.seq,reference:dossier?.reference,statut:'Brouillon'};
        if(dossier)Object.assign(dossier,record);
        else{
          let n=db.importations.length+1,reference;
          do{reference=`IMP-${new Date().getFullYear()}-${String(n++).padStart(3,'0')}`}while(db.importations.some(x=>x.reference===reference));
          record.reference=reference;db.importations.push(record);
        }
        audit(user,dossier?'modification':'création','importations',record,Object.keys(clean));
        save();return send(res,200,{id:record.id,reference:record.reference});
      }
      if(req.method==='DELETE'){
        const id=Number(url.searchParams.get('id')),dossier=db.importations.find(x=>x.id===id);
        if(dossier&&dossier.statut!=='Brouillon')return send(res,400,{erreur:'Un dossier clôturé ne peut pas être supprimé'});
        db.importations=db.importations.filter(x=>x.id!==id);
        if(dossier)audit(user,'suppression','importations',dossier,['fiche']);
        save();return send(res,200,{});
      }
      return send(res,405,{erreur:'Méthode non autorisée'});
    }
    const coll = parts[1], droit = (P[user.role] || {})[coll];
    if (coll === 'stock' && droit && req.method === 'GET') return send(res, 200, db.stock);
    if (!F[coll] || !droit) return send(res, 403, { erreur: 'Accès refusé' });

    if (req.method === 'GET') {
      return send(res, 200, db[coll].filter(x => coll !== 'documents' || okType(user.role, x.type)).map(({ pass, ...r }) => {
        if (['atelier','chefChantier'].includes(user.role)) {
          ['prix','puHT','montant','montantHT','montantTTC','estimationTTC','cautionProvisoireMontant','retenue','revision','acomptesDeduits'].forEach(k=>delete r[k]);
          if (r.lignes) r = { ...r, lignes: r.lignes.map(({ pu, puHT, montant, ...l }) => l) };
        }
        return r;
      }));
    }
    if (droit !== 'rw') return send(res, 403, { erreur: 'Lecture seule' });

    if (req.method === 'POST') {
      const o = {}; F[coll].forEach(k => { if (data[k] !== undefined) o[k] = data[k]; });
      if (coll === 'users' && !P[o.role]) return send(res, 400, { erreur: 'Rôle invalide' });
      if ((F[coll].includes('nom') || coll === 'users') && !String(o.nom || o.login || '').trim()) return send(res, 400, { erreur: 'Le nom est obligatoire' });
      let r = data.id && db[coll].find(x => x.id === data.id);
      if(r && ['decomptes','paiements'].includes(coll)&&String(r.statut||'').toLowerCase()==='validé')return send(res,400,{erreur:'Enregistrement validé : modification impossible'});
      if(r&&marketDocuments.includes(coll)&&['signée','validée','clôturée'].includes(String(r.statut||'').toLowerCase()))
        return send(res,400,{erreur:'Document signé ou validé : déverrouillez-le explicitement avant modification'});
      if(user.role==='chefChantier'){
        if(coll!=='situations')return send(res,403,{erreur:'Le chef de chantier peut uniquement saisir les quantités des situations'});
        if(r&&['signée','validée'].includes(String(r.statut||'').toLowerCase()))return send(res,400,{erreur:'Une situation signée ou validée ne peut plus être modifiée'});
        delete o.statut;
        if(Array.isArray(o.lignes))o.lignes=o.lignes.map(({numero,designation,unite,quantite,localites})=>({numero,designation,unite,quantite,localites}));
      }
      const before=r?JSON.parse(JSON.stringify(r)):null;
      if (coll === 'documents' && !okType(user.role, r ? r.type : o.type)) return send(res, 403, { erreur: 'Accès refusé' });
      if(coll==='articles'&&o.stockMin!==undefined&&(!Number.isFinite(Number(o.stockMin))||Number(o.stockMin)<0))
        return send(res,400,{erreur:'Le seuil de stock doit être un nombre positif ou nul'});
      if(coll==='articles'&&o.stockMin!==undefined)o.stockMin=Number(o.stockMin);
      if(coll==='articles'){
        const key=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
        o.nom=String(o.nom).trim();
        if(o.famille!==undefined)o.famille=String(o.famille).trim().slice(0,60);
        if(db.articles.some(a=>a!==r&&key(a.nom)===key(o.nom)))return send(res,400,{erreur:`Un article porte déjà la désignation « ${o.nom} »`});
      }
      if(coll==='nomenclatures'){
        const productId=Number(o.art??r?.art),lines=o.lignes??r?.lignes;
        if(!db.articles.some(a=>a.id===productId))return send(res,400,{erreur:'Choisissez l’article fabriqué'});
        if(db.nomenclatures.some(n=>n!==r&&n.art===productId))return send(res,400,{erreur:'Cet article a déjà ses composants : modifiez la liste existante'});
        if(!Array.isArray(lines)||!lines.length||lines.some(l=>Number(l.art)===productId||!db.articles.some(a=>a.id===Number(l.art))||!(Number(l.qte)>0)))
          return send(res,400,{erreur:'Ajoutez au moins un composant avec une quantité supérieure à zéro'});
      }
      if(coll==='chantiers'){
        if(o.montant!==undefined&&(!Number.isFinite(Number(o.montant))||Number(o.montant)<0))return send(res,400,{erreur:'Le montant du marché doit être positif'});
        if(o.retenue!==undefined&&(!Number.isFinite(Number(o.retenue))||Number(o.retenue)<0||Number(o.retenue)>100))return send(res,400,{erreur:'La retenue doit être comprise entre 0 et 100 %'});
        if(o.acompte!==undefined&&(!Number.isFinite(Number(o.acompte))||Number(o.acompte)<0))return send(res,400,{erreur:'L’acompte doit être positif'});
        if(o.montant!==undefined)o.montant=Number(o.montant);
        if(o.retenue!==undefined)o.retenue=Number(o.retenue);
        if(o.acompte!==undefined)o.acompte=Number(o.acompte);
        for(const k of ['date','dateFin','receptionProvisoire','receptionDefinitive','garantieFin'])if(o[k]!==undefined&&o[k]!==''&&!validDate(o[k]))return send(res,400,{erreur:'Date invalide'});
      }
      if(coll==='decomptes'){
        const market=db.chantiers.find(x=>x.id==o.chantier||x.id==r?.chantier);
        if(o.qte!==undefined&&(!Number.isFinite(Number(o.qte))||Number(o.qte)<0))return send(res,400,{erreur:'La quantité doit être positive'});
        if(o.pu!==undefined&&(!Number.isFinite(Number(o.pu))||Number(o.pu)<0))return send(res,400,{erreur:'Le prix unitaire doit être positif'});
        if(o.tva!==undefined&&(!Number.isFinite(Number(o.tva))||Number(o.tva)<0||Number(o.tva)>100))return send(res,400,{erreur:'La TVA doit être comprise entre 0 et 100 %'});
        for(const k of ['qte','pu','tva'])if(o[k]!==undefined)o[k]=Number(o[k]);
        if(o.date!==undefined&&!validDate(o.date))return send(res,400,{erreur:'Date du décompte invalide'});
      }
      if(coll==='paiements'){
        if(o.montant!==undefined&&(!Number.isFinite(Number(o.montant))||Number(o.montant)<=0))return send(res,400,{erreur:'Le montant du paiement doit être positif'});
        if(o.montant!==undefined)o.montant=Number(o.montant);
        if(o.echeance!==undefined&&o.echeance!==''&&!validDate(o.echeance))return send(res,400,{erreur:'Échéance invalide'});
        if(o.date!==undefined&&!validDate(o.date))return send(res,400,{erreur:'Date du paiement invalide'});
      }
      if(coll==='avenants'||coll==='couts'||coll==='phases'||coll==='echeanciers'){
        if(o.montant!==undefined&&(!Number.isFinite(Number(o.montant))||Number(o.montant)<0))return send(res,400,{erreur:'Le montant doit être positif'});
        if(o.montant!==undefined)o.montant=Number(o.montant);
        if(o.quantite!==undefined)o.quantite=Number(o.quantite);
        if(o.qtePrevue!==undefined)o.qtePrevue=Number(o.qtePrevue);
        if(o.date!==undefined&&o.date!==''&&!validDate(o.date))return send(res,400,{erreur:'Date invalide'});
        if(o.dateFin!==undefined&&o.dateFin!==''&&!validDate(o.dateFin))return send(res,400,{erreur:'Date invalide'});
      }
      if(coll==='documents'&&['facture','facture_f'].includes(r?.type||o.type)){
        if(o.echeance!==undefined&&o.echeance!==''&&!validDate(o.echeance))return send(res,400,{erreur:'Date d’échéance invalide'});
        if(o.regle!==undefined&&(!Number.isFinite(Number(o.regle))||Number(o.regle)<0))return send(res,400,{erreur:'Le montant réglé doit être positif ou nul'});
        const amount=totalFacture({...r,...o});
        if(o.regle!==undefined&&Number(o.regle)>amount+0.009)return send(res,400,{erreur:'Le montant réglé dépasse le total de la facture'});
        if(o.regle!==undefined)o.regle=Number(o.regle);
      }
      if (coll === 'users') {
        if (db.users.some(x => x.login === o.login && x !== r)) return send(res, 400, { erreur: 'Cet identifiant existe déjà' });
        if (data.pass) o.pass = hash(String(data.pass)); else if (!r) return send(res, 400, { erreur: 'Mot de passe obligatoire' });
      }
      if (coll === 'documents') {
        if (r && r.statut !== 'brouillon') return send(res, 400, { erreur: 'Document validé : modification impossible' });
        if (r) delete o.type;
        else { o.num = num(o.type); o.statut = 'brouillon'; if(['facture','facture_f'].includes(o.type))o.regle=Number(o.regle||0); }
      }
      if(coll==='articles'&&!r&&o.stockMin===undefined)o.stockMin=0;
      if(coll==='comptesBancaires'){
        const rib=String(o.rib||'').replace(/\s/g,'');
        if(!/^\d{24}$/.test(rib))return send(res,400,{erreur:'Le RIB doit contenir exactement 24 chiffres'});
        if(db.comptesBancaires.some(x=>String(x.rib).replace(/\s/g,'')===rib&&x!==r))return send(res,400,{erreur:'Ce RIB est déjà enregistré'});
        if(!String(o.banque||'').trim()||!String(o.intitule||'').trim())return send(res,400,{erreur:'La banque et l’intitulé du compte sont obligatoires'});
        o.rib=rib;
      }
      if(coll==='appelsOffres'){
        if(!String(o.reference||'').trim()||!String(o.objet||'').trim()||!String(o.acheteurPublic||'').trim())return send(res,400,{erreur:'La référence, l’objet et l’acheteur public sont obligatoires'});
        if(!validDateTime(o.dateLimite))return send(res,400,{erreur:'La date limite doit contenir une date et une heure valides'});
        if(db.appelsOffres.some(x=>String(x.reference).toLowerCase()===String(o.reference).toLowerCase()&&x!==r))return send(res,400,{erreur:'Cette référence d’appel d’offres existe déjà'});
        for(const k of ['estimationTTC','cautionProvisoireMontant'])if(o[k]!==undefined&&(!Number.isFinite(Number(o[k]))||Number(o[k])<0))return send(res,400,{erreur:'Les montants de l’appel d’offres doivent être positifs ou nuls'});
        if(o.statut&&!['En préparation','Déposé','Gagné','Perdu','Abandonné'].includes(o.statut))return send(res,400,{erreur:'Statut d’appel d’offres invalide'});
      }
      if(coll==='cautions'){
        const compte=db.comptesBancaires.find(x=>x.id===Number(o.compteBancaire||r?.compteBancaire));
        if(!compte)return send(res,400,{erreur:'Enregistrez et sélectionnez un compte bancaire avant toute demande de caution'});
        if(!['provisoire','définitive','retenue de garantie'].includes(o.type||r?.type))return send(res,400,{erreur:'Type de caution invalide'});
        if(!Number.isFinite(Number(o.montant??r?.montant))||Number(o.montant??r?.montant)<=0)return send(res,400,{erreur:'Le montant de la caution doit être supérieur à zéro'});
        if(o.type==='provisoire'&&!(o.lienId||r?.lienId))return send(res,400,{erreur:'Associez la caution provisoire à un appel d’offres'});
        if(['définitive','retenue de garantie'].includes(o.type||r?.type)&&!(o.lienId||r?.lienId))return send(res,400,{erreur:'Associez la caution au marché concerné'});
        const linkType=o.lienType||r?.lienType,linkId=Number(o.lienId||r?.lienId),linkList=linkType==='Marché'?db.chantiers:db.appelsOffres;
        const expectedLink=(o.type||r?.type)==='provisoire'?'Appel d’offres':'Marché';
        if(linkType!==expectedLink)return send(res,400,{erreur:`Une caution ${o.type||r?.type} doit être liée à un ${expectedLink.toLowerCase()}`});
        if(!linkList.some(x=>x.id===linkId))return send(res,400,{erreur:'Le marché ou l’appel d’offres associé est introuvable'});
        if(o.pdf&&(!/^data:application\/pdf;base64,/.test(o.pdf)||o.pdf.length>14000000))return send(res,400,{erreur:'Le fichier joint doit être un PDF de 10 Mo maximum'});
        o.compteBancaire=compte.id;o.banque=compte.banque;o.rib=compte.rib;
      }
      if(['bordereauPrix','situations','attachements','facturesMarche','decomptesProvisoires','encaissements'].includes(coll)){
        const market=db.chantiers.find(x=>x.id===Number(o.chantier||r?.chantier));
        if(!market)return send(res,400,{erreur:'Sélectionnez un marché valide'});
        o.chantier=market.id;
        if(['situations','attachements','facturesMarche','decomptesProvisoires','encaissements'].includes(coll)&&!r){
          const prefixes={situations:'SIT',attachements:'ATT',facturesMarche:'FAC',decomptesProvisoires:'DCP',encaissements:'ENC'};
          o.numero=nextMarketNumber(coll,market.id,prefixes[coll]);
        }
        if(['bordereauPrix'].includes(coll)){
          if(!String(o.designation||'').trim()||!String(o.unite||'').trim()||!Number.isFinite(Number(o.quantite))||Number(o.quantite)<=0||!Number.isFinite(Number(o.puHT))||Number(o.puHT)<0)
            return send(res,400,{erreur:'Désignation, unité, quantité et prix unitaire HT valides sont obligatoires'});
          if(!r){
            const prices=db.bordereauPrix.filter(x=>x.chantier===market.id),wanted=String(o.numero??'').trim().slice(0,20);
            if(wanted&&prices.some(x=>String(x.numero)===wanted))return send(res,400,{erreur:`Le N° prix ${wanted} existe déjà dans ce marché`});
            o.numero=wanted||String(Math.floor(Math.max(0,...prices.map(x=>Number(x.numero)||0)))+1);
          }
        }
        if(coll==='situations'||coll==='attachements'||coll==='facturesMarche'||coll==='decomptesProvisoires'){
          if(!validDate(o.date||r?.date))return send(res,400,{erreur:'La date du document est obligatoire et doit être valide'});
          if(!Array.isArray(o.lignes||r?.lignes))return send(res,400,{erreur:'Ajoutez au moins une ligne au document'});
        }
        if(coll==='situations'&&user.role!=='chefChantier'&&!['Brouillon','Signée','Validée'].includes(o.statut||r?.statut||'Brouillon'))
          return send(res,400,{erreur:'Statut de situation invalide'});
          if(coll==='situations'&&['Signée','Validée'].includes(o.statut)&&user.role!=='patron')return send(res,403,{erreur:'Seul le patron peut signer ou valider une situation'});
          if(coll==='decomptesProvisoires'&&o.statut==='Validée'&&user.role!=='patron')return send(res,403,{erreur:'Seul le patron peut valider un décompte'});
        if(coll==='situations'&&Array.isArray(o.lignes)){
          for(const l of o.lignes){
            if(!Number.isFinite(Number(l.quantite))||Number(l.quantite)<0)return send(res,400,{erreur:'Les quantités réalisées doivent être positives ou nulles'});
              if(l.localites&&Object.values(l.localites).some(v=>!Number.isFinite(Number(v))||Number(v)<0))return send(res,400,{erreur:'Les quantités par localité doivent être positives ou nulles'});
              const total=Object.values(l.localites||{}).reduce((s,v)=>s+Number(v||0),0);
            if(l.localites&&Math.abs(total-Number(l.quantite))>0.001)return send(res,400,{erreur:'Le total de la ligne doit correspondre à la somme des localités'});
              l.total=Number(l.quantite);l.totalLocalites=total;
          }
            if(['Signée','Validée'].includes(o.statut)){
              const signatures=o.signatures||r?.signatures||{},required=['entreprise','bet','maitreOuvrage'];
              if(required.some(k=>!String(signatures[k]?.nom||'').trim()||!validDate(signatures[k]?.date)))return send(res,400,{erreur:'Renseignez le nom et la date des trois signatures avant validation'});
            }
        }
        if(coll==='encaissements'&&(!Number.isFinite(Number(o.montant))||Number(o.montant)<=0))return send(res,400,{erreur:'Le montant encaissé doit être supérieur à zéro'});
        if(coll==='decomptesProvisoires'&&o.retenue!==undefined){
          const ceiling=Math.round(marketTTC(market)*0.07*100)/100;
          const prior=db.decomptesProvisoires.filter(x=>x.chantier===market.id&&x.id!==r?.id).reduce((s,x)=>s+Number(x.retenue||0),0);
          if(Number(o.retenue)<0||prior+Number(o.retenue)>ceiling+0.009)return send(res,400,{erreur:`La retenue de garantie dépasse le plafond du marché (${ceiling.toFixed(2)} DH)`});
        }
      }
      if(coll==='chantiers'){
        if(o.tauxRG!==undefined&&(!Number.isFinite(Number(o.tauxRG))||Number(o.tauxRG)<0||Number(o.tauxRG)>7))return send(res,400,{erreur:'Le taux de retenue de garantie ne peut pas dépasser 7 %'});
        if(o.compteBancaire!==undefined&&o.compteBancaire!==''&&!db.comptesBancaires.some(x=>x.id===Number(o.compteBancaire)))return send(res,400,{erreur:'Compte bancaire de société invalide'});
        const rawHT=o.montantHT!==undefined&&o.montantHT!==''?o.montantHT:o.montant,ht=rawHT!==undefined&&rawHT!==''?Number(rawHT):marketHT(r),rateRaw=o.tva!==undefined&&o.tva!==''?o.tva:r?.tva??20,rate=Number(rateRaw),ttc=Math.round(ht*(1+rate/100)*100)/100,maxCeiling=Math.round(ttc*.07*100)/100,ceilingRaw=o.plafondRG!==undefined&&o.plafondRG!==''?Number(o.plafondRG):Number(r?.plafondRG||maxCeiling);
        if(!Number.isFinite(ht)||ht<0||!Number.isFinite(rate)||rate<0||!Number.isFinite(ttc)||ttc<0||!Number.isFinite(ceilingRaw)||ceilingRaw<0)return send(res,400,{erreur:'Les montants du marché doivent être positifs ou nuls'});
        if(ceilingRaw>maxCeiling+0.009)return send(res,400,{erreur:`Le plafond de retenue ne peut pas dépasser 7 % du TTC (${maxCeiling.toFixed(2)} DH)`});
        o.montantHT=ht;o.montant=ht;o.tva=rate;o.montantTTC=ttc;o.plafondRG=ceilingRaw;
        if(o.localites!==undefined&&typeof o.localites==='string')o.localites=o.localites.split(',').map(x=>x.trim()).filter(Boolean);
      }
      if(coll==='sousTraitants'){
        o.nom=String(o.nom||'').trim();
        if(o.tarif!==undefined&&o.tarif!==''){
          if(!Number.isFinite(Number(o.tarif))||Number(o.tarif)<0)return send(res,400,{erreur:'Le tarif convenu doit être positif ou nul'});
          o.tarif=Number(o.tarif);
        }
      }
      if(coll==='tresorerieMvt'){
        const sens=o.sens||r?.sens||'Sortie';
        if(!['Sortie','Entrée'].includes(sens))return send(res,400,{erreur:'Sens invalide (Sortie ou Entrée)'});
        o.sens=sens;
        const date=o.date!==undefined?o.date:r?.date;
        if(!validDate(date))return send(res,400,{erreur:'Date du mouvement invalide'});
        const montant=o.montant!==undefined?Number(o.montant):Number(r?.montant);
        if(!Number.isFinite(montant)||montant<=0)return send(res,400,{erreur:'Le montant doit être supérieur à zéro'});
        o.montant=Math.round(montant*100)/100;
        const mode=o.mode||r?.mode||'Espèces';
        if(!['Espèces','Chèque','Virement','Effet'].includes(mode))return send(res,400,{erreur:'Mode de paiement invalide'});
        o.mode=mode;
        const statut=o.statut||r?.statut||'Payé';
        if(!['Payé','Avance','Prévu','Annulé'].includes(statut))return send(res,400,{erreur:'Statut invalide'});
        o.statut=statut;
        const statutFacture=o.statutFacture||r?.statutFacture||(sens==='Entrée'?'Sans objet':'Non facturé');
        if(!['Non facturé','À régulariser','Facturé','Sans objet'].includes(statutFacture))return send(res,400,{erreur:'Statut de facturation invalide'});
        o.statutFacture=statutFacture;
        if(o.sousTraitant!==undefined&&o.sousTraitant!==''){
          if(!db.sousTraitants.some(x=>x.id===Number(o.sousTraitant)))return send(res,400,{erreur:'Sous-traitant introuvable'});
          o.sousTraitant=Number(o.sousTraitant);
        }
        if(o.chantier!==undefined&&o.chantier!==''){
          if(!db.chantiers.some(x=>x.id===Number(o.chantier)))return send(res,400,{erreur:'Marché introuvable'});
          o.chantier=Number(o.chantier);
        }
        if(o.compteBancaire!==undefined&&o.compteBancaire!==''){
          if(!db.comptesBancaires.some(x=>x.id===Number(o.compteBancaire)))return send(res,400,{erreur:'Compte bancaire introuvable'});
          o.compteBancaire=Number(o.compteBancaire);
        }
        const subId=o.sousTraitant!==undefined?o.sousTraitant:r?.sousTraitant;
        const benef=String(o.beneficiaire!==undefined?o.beneficiaire:r?.beneficiaire||'').trim();
        if(!subId&&!benef&&sens==='Sortie'&&['Sous-traitant (non facturé)','Avance sous-traitant'].includes(o.categorie||r?.categorie))
          return send(res,400,{erreur:'Sélectionnez un sous-traitant ou indiquez le bénéficiaire'});
        if(!r)o.numero=nextTrNumber();
      }
      if (r) Object.assign(r, o); else {
        r = { id: ++db.seq, ...o };
        if(coll==='situations'||coll==='decomptesProvisoires'||coll==='attachements'||coll==='facturesMarche'||coll==='encaissements')if(!r.statut)r.statut='Brouillon';
        if(coll==='cautions'){if(!r.statut)r.statut='Demandée';if(!r.dateDemande)r.dateDemande=new Date().toISOString().slice(0,10)}
        db[coll].push(r);
        if (coll === 'chantiers') db.depots.push({ id: ++db.seq, nom: 'Chantier ' + r.nom, chantier: r.id });
      }
      const fields=Object.keys(o).filter(k=>k!=='pass'&&(!before||JSON.stringify(before[k])!==JSON.stringify(r[k])));
      if(fields.length||!before)audit(user,before?'modification':'création',coll,r,fields);
      save(); return send(res, 200, { id: r.id });
    }
    if (req.method === 'DELETE') {
      const id = +url.searchParams.get('id');
      const removed=db[coll].find(x=>x.id===id);
      if (coll === 'documents' && !okType(user.role, (db.documents.find(x => x.id === id) || {}).type)) return send(res, 403, { erreur: 'Accès refusé' });
      if (coll === 'documents' && db.documents.find(x => x.id === id && x.statut !== 'brouillon')) return send(res, 400, { erreur: 'Document validé : suppression impossible' });
      if (coll === 'users' && (id === user.id || db.users.filter(x => x.role === 'patron').length < 2 && db.users.find(x => x.id === id)?.role === 'patron'))
        return send(res, 400, { erreur: 'Impossible de supprimer ce compte' });
      if (coll === 'chantiers') {
        const linked=['decomptes','paiements','avenants','couts','phases','echeanciers','bordereauPrix','situations','attachements','facturesMarche','decomptesProvisoires','encaissements','tresorerieMvt'].some(k=>db[k].some(x=>x.chantier==id))||db.cautions.some(x=>x.lienType==='Marché'&&x.lienId===id);
        if(linked)return send(res,400,{erreur:'Impossible de supprimer ce marché : des opérations y sont liées'});
      }
      if(coll==='sousTraitants'&&db.tresorerieMvt.some(x=>x.sousTraitant==id))
        return send(res,400,{erreur:'Ce sous-traitant est lié à des dépenses de trésorerie et ne peut pas être supprimé'});
      if(coll==='articles'){
        const uses=x=>x.art==id||(x.lignes||x.articles||[]).some(l=>l.art==id);
        if([...db.documents,...db.nomenclatures,...db.importations].some(uses)||Object.entries(db.stock).some(([k,q])=>k.split(':')[0]==id&&Math.abs(q)>1e-9))
          return send(res,400,{erreur:'Cet article est utilisé (document, stock, nomenclature ou importation) : suppression impossible'});
      }
      if(coll==='comptesBancaires'&&(db.cautions.some(x=>x.compteBancaire===id)||db.tresorerieMvt.some(x=>x.compteBancaire===id)))return send(res,400,{erreur:'Ce compte est utilisé par une caution ou un mouvement de trésorerie et ne peut pas être supprimé'});
      if(coll==='appelsOffres'&&(db.cautions.some(x=>x.lienType==='Appel d’offres'&&x.lienId===id)||db.chantiers.some(x=>x.aoOrigine===id)))
        return send(res,400,{erreur:'Cet appel d’offres est lié à une caution ou à un marché et ne peut pas être supprimé'});
      if(coll==='decomptes'&&String(removed?.statut||'').toLowerCase()==='validé')return send(res,400,{erreur:'Décompte validé : modification ou suppression impossible'});
      if(coll==='paiements'&&String(removed?.statut||'').toLowerCase()==='validé')return send(res,400,{erreur:'Paiement validé : modification ou suppression impossible'});
      if((marketDocuments.includes(coll)||coll==='bordereauPrix')&&removed){
        const status=String(removed.statut||'').toLowerCase();
        if(['signée','validée','clôturée'].includes(status))return send(res,400,{erreur:'Document signé ou validé : suppression impossible'});
        const docs=db[coll].filter(x=>x.chantier===removed.chantier),maxId=Math.max(...docs.map(x=>x.id));
        if(removed.id!==maxId)return send(res,400,{erreur:'Seul le dernier brouillon du marché peut être supprimé afin de préserver la numérotation sans trou'});
      }
      db[coll] = db[coll].filter(x => x.id !== id);
      if(removed)audit(user,['documents','paiements'].includes(coll)?'annulation / suppression':'suppression',coll,removed,['fiche']);
      save(); return send(res, 200, {});
    }
    send(res, 405, { erreur: 'Méthode non autorisée' });
  });
}).listen(PORT, '0.0.0.0', () => console.log(`FORAGE ZOHOUR démarré : http://localhost:${PORT}`));
