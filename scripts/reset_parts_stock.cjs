const fs = require('fs');
const path = require('path');
const { initializeApp } = require('firebase/app');
const {
  initializeFirestore,
  collection,
  getDocs,
  writeBatch,
  doc
} = require('firebase/firestore');

async function main() {
  const now = new Date().toISOString();
  console.log('--- RESETTING ALL PARTS STOCK TO 0 ---');

  // 1. Update data_db.json
  const dbPath = path.join(__dirname, '..', 'data_db.json');
  let localCount = 0;
  if (fs.existsSync(dbPath)) {
    const raw = fs.readFileSync(dbPath, 'utf-8');
    const dbData = JSON.parse(raw);
    if (Array.isArray(dbData.parts)) {
      dbData.parts = dbData.parts.map((part) => ({
        ...part,
        stock: 0,
        updatedAt: now
      }));
      localCount = dbData.parts.length;
      fs.writeFileSync(dbPath, JSON.stringify(dbData, null, 2), 'utf-8');
      console.log(`Updated ${localCount} parts in data_db.json (all stock set to 0).`);
    }
  }

  // 2. Update Firestore parts collection
  const configPath = path.join(__dirname, '..', 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    console.error('firebase-applet-config.json not found!');
    process.exit(1);
  }
  const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  const app = initializeApp(config);
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true }, config.firestoreDatabaseId);

  console.log('Querying Firestore parts collection...');
  const partsCol = collection(db, 'parts');
  const snapshot = await getDocs(partsCol);
  const totalFirestoreParts = snapshot.size;
  console.log(`Found ${totalFirestoreParts} parts in Firestore.`);

  if (totalFirestoreParts > 0) {
    let currentBatch = writeBatch(db);
    let batchCount = 0;
    let committedBatches = 0;
    let totalUpdated = 0;

    for (const docSnap of snapshot.docs) {
      const docRef = doc(db, 'parts', docSnap.id);
      currentBatch.update(docRef, {
        stock: 0,
        updatedAt: now
      });
      batchCount++;
      totalUpdated++;

      if (batchCount >= 400) {
        console.log(`Committing batch with ${batchCount} updates...`);
        await currentBatch.commit();
        committedBatches++;
        currentBatch = writeBatch(db);
        batchCount = 0;
      }
    }

    if (batchCount > 0) {
      console.log(`Committing final batch with ${batchCount} updates...`);
      await currentBatch.commit();
      committedBatches++;
    }

    console.log(`Successfully updated ${totalUpdated} Firestore parts in ${committedBatches} batches.`);
  }

  console.log('--- STOCK RESET COMPLETE ---');
  process.exit(0);
}

main().catch((err) => {
  console.error('Error resetting parts stock:', err);
  process.exit(1);
});
