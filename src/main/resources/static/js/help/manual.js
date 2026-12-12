'use strict';
/* ================= v1.10.1: Manuale utente ================= */
const MAN_UL = a => '<ul>' + a.map(x => `<li>${x}</li>`).join('') + '</ul>';
const MAN_TB = (h, r) => `<table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(l => `<tr>${l.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const K = s => s.split('+').map(x => `<kbd>${x}</kbd>`).join('+');
const MANUALE = [
['intro', 'Cos\'è e come si avvia', () => `<p>Repository Personale è un'applicazione in un unico file HTML per conservare query SQL, oggetti di database e applicativi, procedure, integrazioni e anagrafiche di moduli, prodotti, clienti e middleware. Si apre con un doppio clic nel browser; per il salvataggio automatico su file servono Chrome o Edge.</p>
<h3>Primi passi</h3><ol><li>Apri «Impostazioni e dati» e crea o collega il file dati JSON.</li><li>Censisci DBMS, moduli, prodotti (con le versioni) e clienti.</li><li>Associa i prodotti ai clienti.</li><li>Inserisci query e altri oggetti del repository.</li></ol>`],
['dati', 'Salvataggio, backup e condivisione', () => `<p>I dati sono sempre copiati nel browser, che però <b>non è un archivio sicuro</b>: cancellando i dati del sito si perdono. La copia affidabile è il file JSON collegato.</p>
${MAN_TB(['Pulsante in «Impostazioni e dati»', 'Effetto'], [
['Crea/collega file dati…', 'Crea il file JSON e attiva il salvataggio automatico'],
['Collega file esistente…', 'Carica un file già presente (chiede conferma: sostituisce i dati del browser) e lo collega'],
['Salva ora', 'Scrive subito sul file collegato'],
['Esporta backup JSON', 'Scarica una copia datata di tutti i dati'],
['Importa JSON…', 'Sostituisce tutti i dati con quelli del file, dopo conferma'],
['Cancella tutti i dati', 'Non annullabile; anche il file collegato viene sovrascritto']])}
<h3>Barra di stato in alto</h3>${MAN_UL(['<b>Dati salvati solo in questo browser</b>: nessun file collegato.', '<b>Serve riautorizzare</b>: premi «Riautorizza» (il browser lo richiede a ogni nuova sessione).', '<b>Errore nel salvataggio</b>: premi «Riprova»; i dati restano nel browser.', '<b>Salvataggio automatico su…</b>: tutto regolare, con l\'ora dell\'ultimo salvataggio.'])}
<p>Per condividere, metti il file JSON e il file HTML in una cartella SharePoint/OneDrive sincronizzata. Non usarlo contemporaneamente da due PC: vince l'ultimo salvataggio. Quando sostituisci il file HTML con una versione nuova, fai prima un backup.</p>`],
['nav', 'Home, menu e tema', () => `${MAN_UL([
'<b>Home</b>: ricerca rapida nelle query, «Nuova query», «Nuova procedura», indicatori, sezioni a icone e «Attività recenti» cliccabili («Mostra altre» per quelle precedenti).',
'<b>Menu laterale</b> (nelle sezioni): ogni gruppo si apre e si chiude con un clic sul titolo; in fondo «Espandi tutto», «Comprimi tutto» e «Cambia tema». Le sezioni chiuse sono ricordate nel browser.',
'<b>Tema</b>: il pulsante passa a scuro, chiaro e poi di nuovo automatico.'])}
${MAN_TB(['Gruppo', 'Voci'], NAV_GROUPS.map(g => [g.lbl, g.items.map(i => (NAV_ICO[i[0]] || '') + ' ' + i[1]).join(' · ')]))}`],
['query', 'Query', () => `<h3>Elenco</h3><p>Ricerca in titolo, utilizzo, funzionalità, tabelle, viste e SQL. Filtri per DBMS, prodotto, cliente, base/varianti, origine ed etichetta (quando ce ne sono).</p>
<h3>Scheda</h3>${MAN_UL([
'<b>Dati</b>: titolo (obbligatorio), DBMS, query base, utilizzo, funzionalità.',
'<b>Author</b>: chi inserisce la query, scelto tra gli utenti (vedi «Utenti»); obbligatorio per le nuove se esiste almeno un utente selezionabile. <b>Origine</b>: prodotta dall\'Author oppure workaround aziendale.',
'<b>Tabelle e Viste</b>: sola lettura, compilate da intSQL in base agli oggetti rilevati e classificati.',
'<b>Etichette</b> colorate; <b>prodotti, clienti e versioni prodotto</b> (scegli, spunta e premi «Applica»).',
'<b>Codice SQL</b>: numeri di riga, avvisi mentre scrivi (parentesi, DROP, TRUNCATE, DELETE senza WHERE, SELECT senza LIMIT/TOP), «Parole chiave MAIUSCOLE», «Copia SQL».',
'<b>Lucchetti</b> 🔒: bloccano i campi. Dopo il salvataggio si bloccano da soli (opzione disattivabile in «Impostazioni e dati», dove si scelgono anche i lucchetti delle nuove query).'])}
<h3>Versioni</h3>${MAN_UL([
'«Salva (aggiorna v…)» sovrascrive l\'ultima versione; «Salva come nuova versione» ne aggiunge una.',
'Nello <b>Storico versioni</b>: «Carica», «Diff», «Elimina» e scelta della versione predefinita. Aprendo una versione vecchia il salvataggio normale riguarda solo i dati della scheda.'])}
<h3>Varianti</h3><p>«+ Nuova variante di questa query» (dopo aver salvato la base) parte dall'SQL dell'ultima versione. Una query con varianti non si elimina finché le varianti esistono.</p>
<h3>Confronto SQL (diff)</h3><p>Confronto affiancato tra versioni, con la query base, tra varianti o con il testo dell'editor. Opzioni: ignora spazi, ignora maiuscole, mostra righe invariate; ⇄ inverte i lati.</p>`],
['intsql', 'intSQL', () => `<p>Analizza in locale il testo SQL (soprattutto PostgreSQL e Oracle). I controlli sono indicativi: non si collegano al database.</p>${MAN_UL([
'<b>Nella scheda query</b>: riepilogo e «Apri analisi intSQL», con rischi, diagramma dei join, oggetti, colonne, logica e avvisi.',
'<b>Diagramma dei join</b>: azzurro = INNER, arancione tratteggiato = esterno, rosso = nessun legame, grigio = legame nel WHERE; zoom, «Adatta», 100% ed esportazione SVG.',
'<b>Rischi</b>: ogni segnalazione si può marcare «Falso allarme» e ripristinare.',
'<b>Sezione intSQL</b>: copertura e rischi per query, statistiche delle regole, catalogo oggetti (classifica Tabella/Vista) e chiavi uniche facoltative.',
'<b>Compatibilità DBMS</b>: rapporto Oracle ↔ PostgreSQL. Attivando «Modalità cambio DBMS»: proposte → testo di lavoro → confronto → «Attività ultimata» → salvataggio come nuova versione o variante, con autore intSQL. Le versioni esistenti non vengono modificate.'])}`],
['oggetti', 'Repository DB, applicativo e integrazioni', () => `<p>Ogni voce ha un elenco con ricerca e filtri e una scheda con titolo, descrizione, campi specifici, codice e note. Si salva con «Salva».</p>
${MAN_TB(['Voce', 'Campi specifici'], REPO_KEYS.map(k => [REPO[k].ico + ' ' + REPO[k].lbl, REPO[k].fields.map(f => f[1]).join(', ')]))}
${MAN_UL([
'<b>Associazioni</b>: prodotti (per Fogli di stile e Canali: middleware), clienti e versioni; scegli, spunta e premi «Applica».',
'<b>Analisi codice</b>: un solo prodotto, cliente e versione; stato (' + STATI_BUG.join(', ') + '), gravità (' + GRAV.join(', ') + ') e collegamenti ad altri oggetti o query.',
'<b>Versioni dei fogli di stile</b>: come per le query, «Salva (aggiorna v…)» o «Salva come nuova versione», note e versioni middleware per versione, storico con «Carica», «Diff», «Elimina» e versione predefinita.',
'<b>Autore</b>: i fogli salvati da HL7 Studio mostrano il badge; si toglie se ne modifichi il codice a mano.',
'<b>Export canali Mirth</b>: in Mirth Connect esporta il canale (Channels › Export Channel) e importa il file XML con «📂 Importa XML…» dall\'elenco o «📂 Importa file XML…» dalla scheda. L\'XML è conservato così com\'è; ID canale, versione di Mirth, revisione, connettore sorgente e destinazioni vengono letti dall\'XML. «⬇ XML» (elenco) o «⬇ Scarica XML» (scheda) riscarica il file, da reimportare in Mirth con Channels › Import Channel. Se importi dall\'elenco un canale già presente (stesso ID) puoi aggiornarlo invece di crearne uno nuovo.'])}`],
['glossario', 'Glossario colonne', () => `<p>Catalogo del significato funzionale delle colonne, in «Repository DB → Glossario colonne».</p>${MAN_UL([
'<b>Glossario</b>: per ogni colonna il significato funzionale; la tabella è facoltativa (senza tabella la voce vale ovunque, con la tabella ha la precedenza). I campi si modificano direttamente. «Importa un elenco da testo» accetta righe <code>COLONNA;significato</code> o <code>TABELLA.COLONNA;significato</code>.',
'<b>Da censire</b>: colonne presenti nei risultati delle query ma senza significato, dalle più usate; scrivi il significato e premi «Aggiungi».',
'<b>Usi diversi</b>: la stessa colonna filtrata con criteri diversi o chiamata con nomi diversi in query diverse. Sono osservazioni da verificare, non errori; l\'analisi lavora sul solo testo della versione corrente di ogni query.',
'<b>In intSQL</b>: la scheda «Colonne» mostra il significato di ogni colonna del risultato; i pulsanti «＋» sotto la tabella aggiungono al glossario le colonne mancanti.'])}`],
['tf', 'Test funzionali e aggiornamenti', () => `<p>Sezione del Repository applicativo per i rapportini dei test funzionali eseguiti dopo un aggiornamento o un'implementazione.</p>${MAN_UL([
'<b>Nuovo rapporto</b>: scegli cliente e prodotto; la versione di interesse e la fotografia dell\'impianto (prodotti, middleware, CAM, note di configurazione) si precompilano dalle associazioni e si possono modificare. «Ricarica dall\'impianto» rifà la fotografia.',
'<b>Test</b>: per ogni riga area, verifica, risultato atteso, esito (da eseguire, superato, non superato, non applicabile) e note. Gli esiti possibili sono «Da eseguire», «Superato», «Parzialmente superato» (funziona solo in parte o con riserve: spiegalo nelle note), «Non superato» e «Non applicabile». L\'esito complessivo si calcola da solo: «Non superato» se c\'è almeno un test non superato; altrimenti «In corso» se ne restano da eseguire; altrimenti «Parzialmente superato» se almeno uno è parziale; altrimenti «Superato».',
'<b>Template</b>: scheda «Template» dell\'elenco, oppure «Salva come template» da un rapporto. «Applica template» carica i test in un rapporto.',
'<b>Export</b>: «Excel» e «PDF» per ogni rapporto (il PDF si ottiene dalla stampa con «Salva come PDF»); «Elenco in Excel» esporta tutti i rapporti filtrati.',
'<b>Importa da Excel</b>: l\'Excel di un rapporto si può modificare (valori, nuovi test in fondo alla tabella, righe cancellate) e reimportare con «Importa da Excel», dall\'elenco o dalla scheda. Il rapporto d\'origine viene riconosciuto dall\'ID nascosto (non eliminare la colonna ID né il foglio «Dati importazione»); i test senza ID sono nuovi. Il risultato si apre come bozza con un riepilogo e si salva solo con «Salva». L\'Excel dell\'elenco non è importabile.',
'<b>Duplica</b> crea un nuovo rapporto con gli stessi test e gli esiti azzerati. Ctrl+S salva.'])}`],
['proc', 'Procedure', () => `<p>Procedure operative con titolo, descrizione breve, passi e note. Si associano a prodotti e clienti e si collegano alle query; nella scheda query compaiono le procedure collegate. La ricerca copre titolo, descrizione, passi e note.</p>`],
['hl7', 'HL7 Transformation Studio', () => `<h3>Motore XSLT</h3><p>Il motore si sceglie dal menu «Motore» e si può cambiare in ogni momento.</p>${MAN_UL(['<b>XSLT 2.0 — Saxon HE (integrato)</b>: è il motore predefinito ed è incluso nell\'applicazione, senza installazioni né codici di accesso. I fogli con version="2.0" o superiore lo usano in automatico anche se hai scelto un altro motore. I dati restano sul PC.', '<b>XSLT 1.0 — xslt-polyfill</b> da cdnjs (serve Internet) o da file locale: componente di terzi, da verificare nel tuo ambiente.', '<b>Motore del browser</b>: elencato solo se il browser lo include ancora.'])}
<h3>Convertitore pipe ⇄ XML</h3><p>La scheda «⇄ Convertitore pipe ⇄ XML», in alto, è separata dal transformer: converte un messaggio HL7 v2 dal pipe all'XML stile Mirth e viceversa senza motore XSLT. Ogni riquadro si può aprire da file, copiare, scaricare e svuotare; si sceglie se indentare l'XML e quale fine segmento usare nel pipe copiato o scaricato (CR è lo standard HL7). «Usa … nel transformer» porta il testo nel messaggio di prova. Ctrl+Invio converte il riquadro in cui si trova il cursore.</p>
<h3>Uso</h3><ol><li>Incolla il messaggio HL7 v2 (pipe) o XML, oppure usa «Esempio».</li><li>Apri un foglio di stile, scegli un modello (${H7_TPL.map(t => t[1]).join('; ')}) o scrivi nell'editor.</li><li>Inserisci frammenti (${H7_SNIP.map(t => t[1]).join('; ')}) o fai clic su un campo dell'albero per inserirne la lettura nel punto del cursore.</li><li>«Controlla» verifica che l'XML sia ben formato; «Esegui» trasforma.</li><li>Guarda le schede «Risultato», «HL7 (pipe)», «Anteprima HTML», «XML in ingresso»; «Copia» copia il contenuto.</li></ol>
<p>Il messaggio diventa XML nello stile Mirth, ad esempio <code>/HL7Message/PID/PID.5/PID.5.1</code>. In «XPath» puoi provare un'espressione, relativa a <code>HL7Message</code>.</p>
<h3>Salvataggio</h3>${MAN_UL(['Il salvataggio finisce nei <b>Fogli di stile</b> con autore «HL7 Studio».', 'Si può salvare una nuova versione del foglio aperto o un nuovo foglio con le stesse associazioni.', '«Aggiorna» è disponibile solo sull\'ultima versione se è di HL7 Studio: le altre non vengono sovrascritte.', 'Il messaggio nel riquadro non viene salvato, a meno che tu non lo aggiunga al set di prova del foglio. Non scrivere dati di pazienti reali nell\'XSLT né nei messaggi di prova.'])}
<h3>Cerca e sostituisci nell'editor</h3>${MAN_UL(['«🔍 Cerca» sopra l\'editor o <b>Ctrl+F</b> con il cursore nell\'editor: se hai selezionato una parola, la barra parte da quella. Le occorrenze sono evidenziate nel testo e la corrente è in arancione.', '<b>Invio</b> o ↓ (anche <b>F3</b>) va alla successiva, <b>Maiusc+Invio</b> o ↑ (<b>Maiusc+F3</b>) alla precedente; «Aa» distingue maiuscole e minuscole. <b>Esc</b> chiude la barra e lascia selezionata l\'occorrenza corrente nell\'editor.', '«Sostituisci» cambia l\'occorrenza corrente e passa alla successiva; «Tutti» le cambia tutte in un unico passaggio, annullabile con Ctrl+Z.'])}
<h3>Ricerca nei messaggi</h3>${MAN_UL(['<b>Filtra i campi</b> (sotto il messaggio): scrivi un testo, parte di un nome campo o un valore. L\'albero mostra solo i campi che corrispondono e apre i segmenti trovati. Con «campo=valore», ad esempio <code>PID.8.1=F</code>, trovi i campi con quel nome che contengono quel valore.', '<b>Cerca nei messaggi</b> (card sotto il risultato): stessa sintassi, ma su tutti i messaggi di prova di tutti i fogli di stile e sul messaggio nel riquadro. Per ogni messaggio vedi i campi trovati; «Apri» lo carica nel riquadro, insieme al suo foglio se è diverso da quello aperto.', 'La ricerca non distingue maiuscole e minuscole. Se un messaggio non si legge come HL7 o XML, si cerca nel testo riga per riga.'])}
<h3>Set di messaggi di prova</h3><p>Ogni foglio di stile aperto in HL7 Studio ha un proprio set di messaggi, salvato nel foglio (e quindi nel backup JSON) e valido per tutte le sue versioni.</p>${MAN_UL(['<b>Aggiungi</b>: scrivi il messaggio nel riquadro, dagli un nome e premi «＋ Aggiungi il messaggio sopra». «Carica» lo rimette nel riquadro, «Aggiorna testo» ne sostituisce il contenuto, «Elimina» lo toglie dal set.', '<b>Riferimento</b>: è l\'output atteso di un messaggio. «Riferimento» lo imposta con il risultato ottenuto dal testo nell\'editor; «Imposta i riferimenti» lo fa per tutti i messaggi. Conviene farlo quando la trasformazione è quella giusta.', '<b>Esegui tutti con l\'editor</b>: trasforma ogni messaggio con il testo dell\'editor e lo confronta con il riferimento (uguale, diverso, senza riferimento, errore). «Diff» mostra le differenze riga per riga. Il confronto ignora gli spazi a fine riga e i ritorni a capo.', '<b>Confronto tra versioni</b>: scegli due versioni del foglio (o il testo dell\'editor) e confronta gli output di tutti i messaggi, senza bisogno del riferimento.', 'Con Saxon i messaggi si eseguono uno alla volta tramite il ponte: con molti messaggi servono alcuni secondi.'])}`],
['unione', 'Unire due repository', () => `<p>Da «Sistema → Unisci repository» (o «Unisci JSON…» in Impostazioni).</p><ol><li>Scegli la base: il repository aperto o un file.</li><li>Scegli il file da unire.</li><li>Controlla l\'anteprima. Gli elementi si riconoscono per identificativo e poi per nome o titolo.</li><li>Per i conflitti scegli: tieni la base, prendi il secondo, tieni entrambi; per query e fogli di stile anche «Unisci le versioni» (le versioni con codice diverso vengono aggiunte in coda, insieme ai messaggi di prova dei fogli di stile); per i template di test «Unisci i test» (i test mancanti vengono aggiunti in coda).</li><li>Scarica il JSON unificato oppure applicalo al repository aperto (prima viene scaricato un backup).</li></ol><p>Anche i rapporti dei test funzionali e i template sono uniti: si riconoscono per identificativo e poi per titolo, data, cliente e prodotto (i template per nome); cliente, prodotto e versione di un rapporto seguono l\'abbinamento delle anagrafiche. Nelle anagrafiche vince il valore di base e le differenze sono elencate. Le impostazioni restano quelle di base. Ciò che è stato eliminato in un solo repository ricompare.</p>`],
['anag', 'Moduli, prodotti, clienti e configurazioni', () => `${MAN_UL([
'<b>Moduli</b>: vista ad albero; ＋ collega un prodotto esistente o ne crea uno; «Scollega» lo lascia tra i non associati. Un modulo con prodotti non si elimina.',
'<b>Prodotti</b>: modulo, descrizione, versioni e flag <b>Phase out</b>. Un prodotto non assegnato viene collegato al modulo il cui nome è l\'inizio del suo (es. HERO CUP → HERO).',
'<b>Versioni prodotti</b>: data di rilascio, stato, note, clienti che l\'hanno installata e query associate.',
'<b>Clienti</b>: anagrafica e note; «📋 Impianto» apre il censimento di sola lettura di tutto ciò che è associato al cliente (prodotti e middleware installati, query, procedure, oggetti del repository).',
'<b>Prodotti ↔ Clienti</b>: matrice con spunte; filtri (prodotto, cliente, modulo, senza associazioni), versione installata nelle celle, selezione di riga/colonna (☑), copia da un altro cliente, tutti i prodotti di un modulo, clic su prodotto o cliente per il dettaglio, segnalazioni, regola sui clienti e viste salvate, esportazione in Excel/CSV/PDF (i totali sono solo in Excel e PDF), «Annulla» dopo una rimozione.',
'<b>Configurazioni</b>: versione installata, note e CAM (Sì/No, predefinito Sì).'])}
<p>Gli elementi in uso sono protetti: l'eliminazione viene impedita o richiede conferma.</p>`],
['utenti', 'Utenti', () => `<p>La pagina «Utenti» (gruppo Sistema) è l'anagrafica delle persone che compaiono nel repository.</p>${MAN_UL([
'<b>Flag User</b>: l\'utente può essere scelto come «Utente attivo», il cui nome compare nei log applicativi (attività recenti).',
'<b>Flag Author</b>: l\'utente compare come Author delle query. Con il solo flag Author non è selezionabile e resta visibile soltanto nei campi Author dove è già presente; per essere scelto in un campo Author servono entrambi i flag.',
'<b>Alias</b>: altri nomi con cui la stessa persona compare nei dati (separati da virgola). Rinominando un utente, il vecchio nome diventa alias.',
'<b>Unisci in…</b>: unisce due utenti duplicati; nome e alias dell\'utente unito diventano alias di quello scelto. Un utente usato come Author non si elimina: va prima unito.',
'<b>Dati precedenti</b>: aprendo un JSON delle versioni precedenti gli Author già presenti diventano utenti con flag Author e il testo originale resta come alias; l\'ultimo Author usato diventa Utente attivo.'])}`],
['log', 'Log di sistema', () => `<p>La pagina «Log di sistema» (gruppo Sistema) elenca le modifiche principali con data, categoria e utente attivo.</p>${MAN_UL([
'<b>Categorie</b>: query, procedure, oggetti e integrazioni, anagrafiche, utenti, dati (import, export, cancellazione). In «Impostazioni e dati» si sceglie quali registrare.',
'<b>Utente</b>: è l\'utente attivo al momento della modifica (si sceglie in Home o in «Utenti»). Gli eventi ricavati dai dati o precedenti agli utenti possono non averlo.',
'<b>Filtri ed esportazione</b>: ricerca per testo, categoria e utente; «Esporta CSV» scarica l\'elenco filtrato. Un clic su un evento apre la query, la procedura o l\'oggetto.',
'<b>Svuota</b>: cancella gli eventi registrati (si conservano gli ultimi 1000); creazioni e modifiche si ricavano comunque dai dati.'])}`],
['mw', 'Middleware e tipologie DBMS', () => `${MAN_UL(['<b>Middleware e versioni</b>: nome, descrizione, versioni con data di rilascio, stato (' + STATI_VER.map(x => x[1]).join(', ') + ') e note.', '<b>Middleware ↔ Clienti</b>: associazione con versione installata, host/ambiente e note.', '<b>Tipologie DBMS</b>: elenco dei DBMS selezionabili.'])}`],
['tasti', 'Scorciatoie da tastiera', () => `${MAN_TB(['Tasti', 'Dove', 'Azione'], [
[K('Ctrl+S'), 'Scheda query, procedura o oggetto del repository', 'Salva'],
[K('Ctrl+S'), 'HL7 Studio', 'Aggiorna l\'ultima versione se è di HL7 Studio, altrimenti ne crea una nuova; senza foglio aperto ne salva uno nuovo'],
[K('Ctrl+N') + ' *', 'Elenco query, procedure o oggetti del repository', 'Nuovo elemento'],
[K('Ctrl+F'), 'Elenco query', 'Vai alla ricerca'],
[K('Ctrl+Shift+T') + ' *', 'Ovunque', 'Cambia tema'],
[K('Ctrl+\\'), 'Ovunque tranne la Home', 'Richiude o riapre la barra laterale (resta visibile solo con le icone)'],
[K('Ctrl+Invio'), 'Convertitore di HL7 Studio', 'Converte il riquadro in cui si trova il cursore'],
[K('Esc'), 'Analisi intSQL aperta', 'Chiude il pop-up'],
[K('Esc'), 'Scheda query, procedura o oggetto', 'Torna all\'elenco, con richiesta di conferma'],
[K('Esc'), 'Editor di HL7 Studio', 'Chiude i suggerimenti'],
[K('Invio'), 'Ricerca nella Home', 'Cerca nelle query'],
[K('Invio'), 'Editor di HL7 Studio', 'Va a capo mantenendo il rientro'],
[K('Tab'), 'Editor di codice', 'Inserisce due spazi'],
[K('Ctrl+Invio'), 'HL7 Studio', 'Esegue la trasformazione'],
[K('Ctrl+Spazio'), 'Editor di HL7 Studio', 'Suggerisce istruzioni XSLT (dopo «<» o a vuoto) o percorsi del messaggio']])}
<p>* Chrome ed Edge riservano di norma ${K('Ctrl+N')} (nuova finestra) e ${K('Ctrl+Shift+T')} (riapri scheda chiusa): in una normale scheda la scorciatoia non arriva all'applicazione. Usa i pulsanti.</p>`],
['problemi', 'Problemi comuni', () => `${MAN_TB(['Problema', 'Cosa fare'], [
['Non trovo i dati su un altro PC o browser', 'Collega lo stesso file JSON o importa un backup'],
['Un campo non è modificabile', 'Sblocca il lucchetto; Tabelle e Viste sono automatiche'],
['Non riesco a eliminare un elemento', 'È in uso: il messaggio indica quali collegamenti rimuovere'],
['HL7 Studio non esegue la trasformazione', 'Carica il motore XSLT e controlla il messaggio di errore sotto l\'editor'],
['Il motore da cdnjs non si carica', 'Rete o criteri aziendali: usa il file locale']])}`],
['storia', 'Registro delle versioni', () => CHANGELOG.map(c => `<h3>v${c.v} · ${c.titolo}${c.data ? ' · ' + c.data : ''}</h3>${MAN_UL(c.voci.map(esc))}`).join('')]
];
const manBody = () => `<nav class="man-toc" aria-label="Indice"><b>Indice</b><ol>${MANUALE.map(s => `<li><a href="#man-${s[0]}">${s[1]}</a></li>`).join('')}</ol></nav>`
  + MANUALE.map((s, i) => `<section id="man-${s[0]}"><h2>${i + 1}. ${s[1]}</h2>${s[2]()}</section>`).join('');
function manDocument(){
  return `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Manuale utente v${CHANGELOG[0].v}</title>
<style>body{font:15px/1.55 system-ui,Segoe UI,Arial,sans-serif;color:#1d2330;background:#fff;max-width:860px;margin:0 auto;padding:24px 16px}h1{margin-bottom:0}h2{border-bottom:2px solid #2457d6;padding-bottom:4px;margin-top:32px}h3{margin-bottom:4px}table{border-collapse:collapse;width:100%;margin:10px 0}th,td{border:1px solid #ccd2dd;padding:6px 8px;text-align:left;vertical-align:top}th{background:#eef1f7}kbd{border:1px solid #aab;border-radius:4px;padding:0 5px;font:12px ui-monospace,Consolas,monospace;white-space:nowrap}code{overflow-wrap:anywhere}a{color:#2457d6}button{font:inherit;padding:6px 14px;cursor:pointer}@media print{button{display:none}h2,h3{break-after:avoid}tr{break-inside:avoid}body{max-width:none;padding:0;font-size:11pt}}</style></head>
<body><h1>Repository Personale · Manuale utente</h1><p>Versione ${CHANGELOG[0].v}</p><button onclick="window.print()">Stampa / salva in PDF</button>
${manBody()}
</body></html>`;
}
function manDownload(){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([manDocument()], {type: 'text/html;charset=utf-8'}));
  a.download = 'Manuale_utente_Repository_v' + CHANGELOG[0].v + '.html'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function viewManuale(){
  return `<h2>Manuale utente · v${CHANGELOG[0].v}</h2>
  <div class="bar"><button class="pri" data-act="mandl">⬇ Scarica il manuale</button><span class="muted">File HTML consultabile anche senza l'applicazione; da lì si stampa o si salva in PDF.</span></div>
  <div class="card man">${manBody()}</div>`;
}
document.addEventListener('click', e => {
  const a = e.target.closest('.man-toc a'); if(!a) return;
  e.preventDefault(); const t = document.getElementById(a.getAttribute('href').slice(1)); if(t) t.scrollIntoView();
});

