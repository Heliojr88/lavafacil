import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

interface FirebaseAppletConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

interface AdminServicesBundle {
  app: App;
  auth: Auth;
  db: Firestore;
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedBundle: AdminServicesBundle | null = null;

function loadAppletConfig(): FirebaseAppletConfigFile {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('Arquivo firebase-applet-config.json não encontrado no servidor.');
  }
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfigFile;
}

export function getFirebaseAdminServices(): AdminServicesBundle {
  if (cachedBundle) return cachedBundle;

  const config = loadAppletConfig();
  const projectId = (
    process.env.VITE_FIREBASE_PROJECT_ID ||
    config.projectId ||
    ''
  ).trim();
  const firestoreDatabaseId = (
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    config.firestoreDatabaseId ||
    ''
  ).trim();

  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error(
      'Firebase ainda não configurado com um projectId válido em firebase-applet-config.json.'
    );
  }

  const app = getApps().length
    ? getApp()
    : initializeApp({
        projectId,
      });

  const auth = getAuth(app);
  const db =
    firestoreDatabaseId && firestoreDatabaseId !== '(default)'
      ? getFirestore(app, firestoreDatabaseId)
      : getFirestore(app);

  cachedBundle = {
    app,
    auth,
    db,
    projectId,
    firestoreDatabaseId: firestoreDatabaseId || '(default)',
  };

  return cachedBundle;
}
