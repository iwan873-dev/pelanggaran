import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  storage,
  testConnection,
  tsToIso,
} from '../lib/firebase';
import type {
  AcademicYear,
  AccumulationPolicy,
  AppMode,
  AuditLog,
  CoachingRecord,
  NavMenuId,
  PointThreshold,
  PromotionTransaction,
  SchoolClass,
  SchoolSetting,
  Semester,
  Student,
  StudentClassHistory,
  StudentPointSummary,
  Teacher,
  UserAccount,
  UserInvite,
  UserRole,
  ViolationMaster,
  ViolationRecord,
  DashboardWidgetPreferences,
  DashboardWidgetId,
} from '../types/sipps';
import { canAccessMenu, DEFAULT_DASHBOARD_PREFERENCES, ROLE_LABELS } from '../types/sipps';
import { createInitialSeedData, ROLE_DEFAULT_CREDENTIALS, SANDBOX_USERS } from '../data/seedData';
import { computeStudentPointsMap, type ComputedStudentPoints } from '../utils/points';
import { compareViolationCodes, getNextViolationCode } from '../utils/violationCode';
import { ToastContainer, type ToastItem } from '../components/Toast';

const SANDBOX_STORAGE_KEY = 'sipps_sandbox_store_v1';

interface SandboxStore {
  users: UserAccount[];
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  academicYears: AcademicYear[];
  semesters: Semester[];
  violationsMaster: ViolationMaster[];
  violationRecords: ViolationRecord[];
  classHistories: StudentClassHistory[];
  pointSummaries: StudentPointSummary[];
  coachingRecords: CoachingRecord[];
  schoolSettings: SchoolSetting;
  promotionTransactions: PromotionTransaction[];
  auditLogs: AuditLog[];
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function loadSandboxStore(): SandboxStore {
  try {
    const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SandboxStore;
      if (parsed && parsed.schoolSettings && Array.isArray(parsed.students)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  const seed = createInitialSeedData('sandbox-super-admin');
  return {
    users: SANDBOX_USERS,
    students: seed.students,
    teachers: seed.teachers,
    classes: seed.classes,
    academicYears: seed.academicYears,
    semesters: seed.semesters,
    violationsMaster: seed.violationsMaster,
    violationRecords: seed.violationRecords,
    classHistories: seed.classHistories,
    pointSummaries: [],
    coachingRecords: seed.coachingRecords,
    schoolSettings: seed.schoolSettings,
    promotionTransactions: [],
    auditLogs: seed.auditLogs,
  };
}

interface AppContextValue {
  appMode: AppMode | null;
  authReady: boolean;
  isOnline: boolean;
  currentUser: UserAccount | null;
  pendingActivationEmail: string | null;
  activeMenu: NavMenuId;
  setActiveMenu: (menu: NavMenuId) => void;
  selectedStudentId: string | null;
  openStudentProfile: (studentId: string) => void;
  quickInputStudentId: string | null;
  openQuickInputForStudent: (studentId: string) => void;
  clearQuickInputStudentId: () => void;

  // Auth actions
  loginWithRoleCredentials: (payload: {
    identifier: string;
    password: string;
    role?: UserRole;
    mode?: 'firebase' | 'local';
  }) => Promise<{ ok: boolean; error?: string; needsEmailProviderSetup?: boolean }>;
  logout: () => Promise<void>;
  resetSandboxData: () => void;

  // Data collections
  users: UserAccount[];
  userInvites: UserInvite[];
  students: Student[];
  teachers: Teacher[];
  classes: SchoolClass[];
  academicYears: AcademicYear[];
  semesters: Semester[];
  violationsMaster: ViolationMaster[];
  violationRecords: ViolationRecord[];
  classHistories: StudentClassHistory[];
  pointSummaries: StudentPointSummary[];
  coachingRecords: CoachingRecord[];
  schoolSettings: SchoolSetting;
  promotionTransactions: PromotionTransaction[];
  auditLogs: AuditLog[];

  // Computed points map
  pointsMap: Record<string, ComputedStudentPoints>;
  loadingData: boolean;

  // Toast helper
  notify: (type: ToastItem['type'], message: string) => void;

  // CRUD & Business Actions
  seedFirestoreInitialData: () => Promise<void>;
  saveStudent: (data: Partial<Student> & { id?: string }, isNew: boolean) => Promise<void>;
  bulkImportStudents: (rows: Omit<Student, 'id' | 'createdAt' | 'updatedAt'>[]) => Promise<{ added: number; skipped: number }>;
  toggleStudentStatus: (student: Student, newStatus: Student['status']) => Promise<void>;

  saveTeacher: (data: Partial<Teacher>, isNew: boolean) => Promise<void>;
  bulkImportTeachers: (
    rows: Array<{
      nip?: string;
      fullName: string;
      canInputViolation?: boolean;
      homeroomClassName?: string;
      isActive?: boolean;
    }>
  ) => Promise<{ added: number; skipped: number }>;
  saveClass: (data: Partial<SchoolClass>, isNew: boolean) => Promise<void>;
  bulkImportClasses: (
    rows: Array<{
      name: string;
      gradeLevel?: string;
      academicYearName?: string;
      homeroomTeacherName?: string;
      isActive?: boolean;
    }>
  ) => Promise<{ added: number; skipped: number }>;

  saveViolationMaster: (data: Partial<ViolationMaster>, isNew: boolean) => Promise<void>;
  bulkImportViolationsMaster: (
    rows: Array<Omit<ViolationMaster, 'id' | 'code' | 'createdAt' | 'updatedAt'> & { code?: string }>
  ) => Promise<{ added: number; skipped: number }>;

  createViolationRecord: (payload: {
    incidentDate: string;
    studentId: string;
    violationId: string;
    chronology: string;
    location: string;
    evidenceUrl?: string;
    notes?: string;
  }) => Promise<void>;
  createBulkViolationRecords: (payload: {
    incidentDate: string;
    studentIds: string[];
    violationId: string;
    chronology: string;
    location: string;
    evidenceUrl?: string;
    notes?: string;
  }) => Promise<number>;
  updateViolationRecord: (
    record: ViolationRecord,
    updates: Partial<Pick<ViolationRecord, 'chronology' | 'location' | 'notes' | 'status' | 'incidentDate'>>
  ) => Promise<void>;

  createCoachingRecord: (payload: {
    coachingDate: string;
    studentId: string;
    coachingType: CoachingRecord['coachingType'];
    notes: string;
    followUp: string;
    completionStatus: CoachingRecord['completionStatus'];
  }) => Promise<void>;
  updateCoachingRecord: (
    record: CoachingRecord,
    updates: Partial<Pick<CoachingRecord, 'notes' | 'followUp' | 'completionStatus' | 'coachingType'>>
  ) => Promise<void>;

  saveAcademicYear: (data: Partial<AcademicYear>, isNew: boolean) => Promise<void>;
  activateAcademicYear: (year: AcademicYear) => Promise<void>;
  archiveAcademicYear: (year: AcademicYear) => Promise<void>;

  saveSemester: (data: Partial<Semester>, isNew: boolean) => Promise<void>;
  activateSemester: (sem: Semester) => Promise<void>;

  saveSchoolSettings: (updates: Partial<SchoolSetting>) => Promise<void>;
  updateAccumulationPolicy: (policy: AccumulationPolicy) => Promise<void>;
  updatePointThresholds: (thresholds: PointThreshold[]) => Promise<void>;

  executeMassPromotion: (payload: {
    sourceAcademicYearId: string;
    targetAcademicYearId: string;
    mappings: { sourceClassId: string; targetClassId: string; studentIds: string[] }[];
    notes?: string;
  }) => Promise<void>;
  executeManualPromotion: (payload: {
    sourceAcademicYearId: string;
    targetAcademicYearId: string;
    studentId: string;
    actionStatus: 'Naik Kelas' | 'Tinggal Kelas' | 'Pindah Sekolah' | 'Lulus';
    targetClassId?: string;
    notes?: string;
  }) => Promise<void>;
  revertPromotionTransaction: (tx: PromotionTransaction) => Promise<void>;

  saveUserOrInvite: (payload: {
    email?: string;
    displayName: string;
    role: UserRole;
    teacherId?: string;
    assignedClassIds?: string[];
    isActive: boolean;
    existingUid?: string;
    existingInviteId?: string;
  }) => Promise<void>;
  removeAdminAccess: (target: {
    uid?: string;
    inviteId?: string;
    displayName: string;
  }) => Promise<void>;

  saveDashboardPreferences: (prefs: DashboardWidgetPreferences) => Promise<void>;
  reconcileAllPointSummaries: () => Promise<void>;
  purgeSchoolData: (targets: {
    students: boolean;
    teachers: boolean;
    violations: boolean;
  }) => Promise<void>;
  uploadFileToStorage: (file: File, folder: string) => Promise<string>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const useApp = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider');
  return ctx;
};

const EMPTY_SEED = createInitialSeedData('system');

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appMode, setAppMode] = useState<AppMode | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [pendingActivationEmail, setPendingActivationEmail] = useState<string | null>(null);

  const [activeMenu, setActiveMenuState] = useState<NavMenuId>('dashboard');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [quickInputStudentId, setQuickInputStudentId] = useState<string | null>(null);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [userInvites, setUserInvites] = useState<UserInvite[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [violationsMaster, setViolationsMaster] = useState<ViolationMaster[]>([]);
  const [violationRecords, setViolationRecords] = useState<ViolationRecord[]>([]);
  const [classHistories, setClassHistories] = useState<StudentClassHistory[]>([]);
  const [pointSummaries, setPointSummaries] = useState<StudentPointSummary[]>([]);
  const [coachingRecords, setCoachingRecords] = useState<CoachingRecord[]>([]);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSetting>(EMPTY_SEED.schoolSettings);
  const [promotionTransactions, setPromotionTransactions] = useState<PromotionTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = makeId('toast');
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Test Firestore connection at boot
  useEffect(() => {
    testConnection().then((ok) => setIsOnline(ok));
  }, []);

  // Sync Sandbox data to localStorage & React state
  const applySandboxStore = useCallback((store: SandboxStore) => {
    localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(store));
    setUsers(store.users);
    setUserInvites([]);
    setStudents(store.students);
    setTeachers(store.teachers);
    setClasses(store.classes);
    setAcademicYears(store.academicYears);
    setSemesters(store.semesters);
    setViolationsMaster(store.violationsMaster);
    setViolationRecords(store.violationRecords);
    setClassHistories(store.classHistories);
    setPointSummaries(store.pointSummaries);
    setCoachingRecords(store.coachingRecords);
    setSchoolSettings(store.schoolSettings);
    setPromotionTransactions(store.promotionTransactions);
    setAuditLogs(store.auditLogs);
  }, []);

  const updateSandboxStore = useCallback(
    (updater: (prev: SandboxStore) => SandboxStore) => {
      const current = loadSandboxStore();
      const next = updater(current);
      applySandboxStore(next);
    },
    [applySandboxStore]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (appMode === 'sandbox') {
        setAuthReady(true);
        return;
      }

      if (!fbUser) {
        setCurrentUser(null);
        setPendingActivationEmail(null);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = snap.data();
          const account: UserAccount = {
            uid: data.uid,
            email: data.email,
            displayName: data.displayName,
            role: data.role,
            teacherId: data.teacherId,
            inviteId: data.inviteId,
            assignedClassIds: data.assignedClassIds || [],
            dashboardPreferences:
              data.dashboardPreferences && typeof data.dashboardPreferences === 'object'
                ? (data.dashboardPreferences as Partial<DashboardWidgetPreferences>)
                : undefined,
            isActive: Boolean(data.isActive),
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
          if (!account.isActive) {
            setPendingActivationEmail(account.email);
            setCurrentUser(null);
          } else {
            setPendingActivationEmail(null);
            setCurrentUser(account);
            setAppMode('firebase');
          }
        } else {
          const email = (fbUser.email || '').toLowerCase();
          const matchedRoleCred = ROLE_DEFAULT_CREDENTIALS.find(
            (c) => c.email.toLowerCase() === email
          );
          const sandboxSeedUser = matchedRoleCred
            ? SANDBOX_USERS.find((u) => u.uid === matchedRoleCred.uid)
            : undefined;
          const isBootstrap =
            (email === 'iwan873@guru.sma.belajar.id' && fbUser.emailVerified) ||
            email === 'admin@sman1cendekia.sch.id';

          let inviteDoc: UserInvite | null = null;
          if (!isBootstrap && !matchedRoleCred && email) {
            try {
              const inviteQ = query(collection(db, 'userInvites'), where('email', '==', email));
              const inviteSnaps = await getDocs(inviteQ);
              if (!inviteSnaps.empty) {
                const d = inviteSnaps.docs[0].data();
                inviteDoc = {
                  id: d.id,
                  email: d.email,
                  displayName: d.displayName,
                  role: d.role,
                  teacherId: d.teacherId,
                  assignedClassIds: d.assignedClassIds || [],
                  isActive: Boolean(d.isActive),
                  createdAt: tsToIso(d.createdAt),
                  updatedAt: tsToIso(d.updatedAt),
                };
              }
            } catch (err) {
              console.warn('Tidak dapat membaca undangan pengguna:', err);
            }
          }

          const resolvedRole: UserRole = isBootstrap
            ? 'super_admin'
            : matchedRoleCred?.role || inviteDoc?.role || 'guru';
          const resolvedActive =
            isBootstrap || Boolean(matchedRoleCred)
              ? true
              : inviteDoc
              ? inviteDoc.isActive
              : false;
          const resolvedTeacherId = sandboxSeedUser?.teacherId || inviteDoc?.teacherId;
          const resolvedAssignedClasses =
            sandboxSeedUser?.assignedClassIds && sandboxSeedUser.assignedClassIds.length > 0
              ? sandboxSeedUser.assignedClassIds
              : inviteDoc?.assignedClassIds || [];

          const newAccountPayload: Record<string, unknown> = {
            uid: fbUser.uid,
            email: fbUser.email || '',
            displayName:
              matchedRoleCred?.displayName ||
              inviteDoc?.displayName ||
              fbUser.displayName ||
              fbUser.email ||
              'Pengguna',
            role: resolvedRole,
            isActive: resolvedActive,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (inviteDoc?.id) newAccountPayload.inviteId = inviteDoc.id;
          if (resolvedTeacherId) newAccountPayload.teacherId = resolvedTeacherId;
          if (resolvedAssignedClasses.length > 0) {
            newAccountPayload.assignedClassIds = resolvedAssignedClasses;
          }

          await setDoc(userRef, newAccountPayload);

          if (resolvedActive) {
            setPendingActivationEmail(null);
            setCurrentUser({
              uid: fbUser.uid,
              email: String(newAccountPayload.email),
              displayName: String(newAccountPayload.displayName),
              role: resolvedRole,
              teacherId: resolvedTeacherId,
              assignedClassIds: resolvedAssignedClasses,
              isActive: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
            setAppMode('firebase');
          } else {
            setPendingActivationEmail(fbUser.email || '');
            setCurrentUser(null);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [appMode]);

  // Firestore real-time subscriptions when authenticated in Firebase mode
  useEffect(() => {
    if (appMode !== 'firebase' || !authReady || !currentUser || !currentUser.isActive) {
      return;
    }

    setLoadingData(true);
    const unsubs: (() => void)[] = [];
    const role = currentUser.role;
    const isAdminOrKesiswaan = role === 'super_admin' || role === 'admin_kesiswaan';

    const subscribe = (
      path: string,
      qRef: ReturnType<typeof query> | ReturnType<typeof collection>,
      onData: (docs: Record<string, unknown>[]) => void
    ) => {
      const unsub = onSnapshot(
        qRef,
        (snapshot) => {
          const items = snapshot.docs.map((d) => ({
            ...(d.data() as Record<string, unknown>),
            _docId: d.id,
          }));
          onData(items);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, path);
        }
      );
      unsubs.push(unsub);
    };

    // School Settings
    subscribe('schoolSettings', collection(db, 'schoolSettings'), (docs) => {
      const found = docs.find((d) => d.id === 'main') || docs[0];
      if (found) {
        setSchoolSettings({
          id: String(found.id),
          schoolName: String(found.schoolName || 'Sekolah SIPPS'),
          npsn: String(found.npsn || '-'),
          address: String(found.address || ''),
          logoUrl: String(found.logoUrl || ''),
          principalName: String(found.principalName || ''),
          vicePrincipalStudentAffairs: String(found.vicePrincipalStudentAffairs || ''),
          activeAcademicYearId: String(found.activeAcademicYearId || ''),
          activeAcademicYearName: String(found.activeAcademicYearName || ''),
          activeSemesterId: String(found.activeSemesterId || ''),
          activeSemesterName: String(found.activeSemesterName || ''),
          accumulationPolicy: (found.accumulationPolicy as AccumulationPolicy) || 'cumulative_with_history',
          pointThresholds: Array.isArray(found.pointThresholds)
            ? (found.pointThresholds as PointThreshold[])
            : EMPTY_SEED.schoolSettings.pointThresholds,
          updatedAt: tsToIso(found.updatedAt),
          updatedBy: found.updatedBy ? String(found.updatedBy) : undefined,
        });
      }
      setLoadingData(false);
    });

    // Academic Years & Semesters
    subscribe('academicYears', collection(db, 'academicYears'), (docs) => {
      setAcademicYears(
        docs.map((d) => ({
          id: String(d.id),
          name: String(d.name),
          startDate: String(d.startDate),
          endDate: String(d.endDate),
          status: d.status as AcademicYear['status'],
          isActive: Boolean(d.isActive),
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        }))
      );
    });

    subscribe('semesters', collection(db, 'semesters'), (docs) => {
      setSemesters(
        docs.map((d) => ({
          id: String(d.id),
          academicYearId: String(d.academicYearId),
          academicYearName: d.academicYearName ? String(d.academicYearName) : undefined,
          name: d.name as Semester['name'],
          startDate: String(d.startDate),
          endDate: String(d.endDate),
          isActive: Boolean(d.isActive),
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        }))
      );
    });

    // Classes & Teachers & Violations Master
    subscribe('classes', collection(db, 'classes'), (docs) => {
      setClasses(
        docs.map((d) => ({
          id: String(d.id),
          name: String(d.name),
          gradeLevel: d.gradeLevel as SchoolClass['gradeLevel'],
          academicYearId: String(d.academicYearId),
          homeroomTeacherId: d.homeroomTeacherId ? String(d.homeroomTeacherId) : undefined,
          homeroomTeacherName: d.homeroomTeacherName ? String(d.homeroomTeacherName) : undefined,
          homeroomTeacherUid: d.homeroomTeacherUid ? String(d.homeroomTeacherUid) : undefined,
          isActive: Boolean(d.isActive),
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        }))
      );
    });

    subscribe('teachers', collection(db, 'teachers'), (docs) => {
      setTeachers(
        docs.map((d) => ({
          id: String(d.id),
          nip: d.nip ? String(d.nip) : undefined,
          fullName: String(d.fullName),
          email: d.email ? String(d.email) : undefined,
          phone: d.phone ? String(d.phone) : undefined,
          subject: d.subject ? String(d.subject) : undefined,
          canInputViolation: Boolean(d.canInputViolation),
          homeroomClassId: d.homeroomClassId ? String(d.homeroomClassId) : undefined,
          accessibleClassIds: Array.isArray(d.accessibleClassIds) ? (d.accessibleClassIds as string[]) : [],
          isActive: Boolean(d.isActive),
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        }))
      );
    });

    subscribe('violationsMaster', collection(db, 'violationsMaster'), (docs) => {
      setViolationsMaster(
        docs
          .map((d) => ({
            id: String(d.id),
            code: String(d.code),
            name: String(d.name),
            category: d.category as ViolationMaster['category'],
            description: d.description ? String(d.description) : undefined,
            points: Number(d.points),
            severityLevel: d.severityLevel ? String(d.severityLevel) : undefined,
            isActive: Boolean(d.isActive),
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          }))
          .sort(compareViolationCodes)
      );
    });

    // Students (scoped by role per firestore.rules)
    const assignedClassIds = currentUser.assignedClassIds || [];
    const studentQuery =
      role === 'wali_kelas'
        ? assignedClassIds.length === 1
          ? query(collection(db, 'students'), where('currentClassId', '==', assignedClassIds[0]))
          : assignedClassIds.length > 1
          ? query(collection(db, 'students'), where('currentClassId', 'in', assignedClassIds.slice(0, 10)))
          : query(collection(db, 'students'), where('homeroomTeacherUid', '==', currentUser.uid))
        : role === 'guru'
        ? query(collection(db, 'students'), where('status', '==', 'Aktif'))
        : collection(db, 'students');

    subscribe('students', studentQuery, (docs) => {
      setStudents(
        docs.map((d) => ({
          id: String(d.id),
          nis: String(d.nis),
          nisn: d.nisn ? String(d.nisn) : undefined,
          fullName: String(d.fullName),
          gender: d.gender as 'L' | 'P',
          birthPlace: d.birthPlace ? String(d.birthPlace) : undefined,
          birthDate: d.birthDate ? String(d.birthDate) : undefined,
          address: d.address ? String(d.address) : undefined,
          currentClassId: String(d.currentClassId),
          currentClassName: String(d.currentClassName),
          homeroomTeacherUid: d.homeroomTeacherUid ? String(d.homeroomTeacherUid) : undefined,
          entryYear: Number(d.entryYear),
          parentName: d.parentName ? String(d.parentName) : undefined,
          parentPhone: d.parentPhone ? String(d.parentPhone) : undefined,
          status: d.status as Student['status'],
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        }))
      );
    });

    // Violation Records (scoped by role)
    const vrQuery = isAdminOrKesiswaan
      ? collection(db, 'violationRecords')
      : role === 'wali_kelas'
      ? assignedClassIds.length === 1
        ? query(collection(db, 'violationRecords'), where('classId', '==', assignedClassIds[0]))
        : assignedClassIds.length > 1
        ? query(collection(db, 'violationRecords'), where('classId', 'in', assignedClassIds.slice(0, 10)))
        : query(collection(db, 'violationRecords'), where('homeroomTeacherUid', '==', currentUser.uid))
      : query(collection(db, 'violationRecords'), where('recorderUserId', '==', currentUser.uid));

    subscribe('violationRecords', vrQuery, (docs) => {
      setViolationRecords(
        docs.map((d) => ({
          id: String(d.id),
          incidentDate: String(d.incidentDate),
          studentId: String(d.studentId),
          studentNis: d.studentNis ? String(d.studentNis) : undefined,
          studentName: String(d.studentName),
          classId: String(d.classId),
          className: String(d.className),
          homeroomTeacherUid: d.homeroomTeacherUid ? String(d.homeroomTeacherUid) : undefined,
          academicYearId: String(d.academicYearId),
          academicYearName: d.academicYearName ? String(d.academicYearName) : undefined,
          semesterId: String(d.semesterId),
          semesterName: d.semesterName ? String(d.semesterName) : undefined,
          violationId: String(d.violationId),
          violationCode: d.violationCode ? String(d.violationCode) : undefined,
          violationNameSnapshot: String(d.violationNameSnapshot),
          categorySnapshot: d.categorySnapshot as ViolationRecord['categorySnapshot'],
          pointsSnapshot: Number(d.pointsSnapshot),
          severitySnapshot: d.severitySnapshot ? String(d.severitySnapshot) : undefined,
          chronology: String(d.chronology),
          location: String(d.location),
          recorderUserId: String(d.recorderUserId),
          recorderName: String(d.recorderName),
          evidenceUrl: d.evidenceUrl ? String(d.evidenceUrl) : undefined,
          notes: d.notes ? String(d.notes) : undefined,
          status: d.status as ViolationRecord['status'],
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        }))
      );
    });

    // Coaching Records (scoped by role)
    if (isAdminOrKesiswaan || role === 'wali_kelas') {
      const crQuery = isAdminOrKesiswaan
        ? collection(db, 'coachingRecords')
        : assignedClassIds.length === 1
        ? query(collection(db, 'coachingRecords'), where('classId', '==', assignedClassIds[0]))
        : assignedClassIds.length > 1
        ? query(collection(db, 'coachingRecords'), where('classId', 'in', assignedClassIds.slice(0, 10)))
        : query(collection(db, 'coachingRecords'), where('homeroomTeacherUid', '==', currentUser.uid));

      subscribe('coachingRecords', crQuery, (docs) => {
        setCoachingRecords(
          docs.map((d) => ({
            id: String(d.id),
            coachingDate: String(d.coachingDate),
            studentId: String(d.studentId),
            studentNis: d.studentNis ? String(d.studentNis) : undefined,
            studentName: String(d.studentName),
            classId: d.classId ? String(d.classId) : undefined,
            className: d.className ? String(d.className) : undefined,
            homeroomTeacherUid: d.homeroomTeacherUid ? String(d.homeroomTeacherUid) : undefined,
            academicYearId: d.academicYearId ? String(d.academicYearId) : undefined,
            semesterId: d.semesterId ? String(d.semesterId) : undefined,
            pointsAtCoaching: Number(d.pointsAtCoaching),
            coachingType: d.coachingType as CoachingRecord['coachingType'],
            coachUserId: String(d.coachUserId),
            coachName: String(d.coachName),
            notes: d.notes ? String(d.notes) : undefined,
            followUp: d.followUp ? String(d.followUp) : undefined,
            completionStatus: d.completionStatus as CoachingRecord['completionStatus'],
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          }))
        );
      });
    }

    // Class Histories & Point Summaries
    subscribe('studentClassHistory', collection(db, 'studentClassHistory'), (docs) => {
      setClassHistories(
        docs.map((d) => ({
          id: String(d.id),
          studentId: String(d.studentId),
          studentNis: d.studentNis ? String(d.studentNis) : undefined,
          studentName: d.studentName ? String(d.studentName) : undefined,
          academicYearId: String(d.academicYearId),
          academicYearName: d.academicYearName ? String(d.academicYearName) : undefined,
          classId: String(d.classId),
          className: String(d.className),
          gradeLevel: d.gradeLevel as StudentClassHistory['gradeLevel'],
          status: d.status as StudentClassHistory['status'],
          promotionTransactionId: d.promotionTransactionId ? String(d.promotionTransactionId) : undefined,
          createdAt: tsToIso(d.createdAt),
          createdBy: String(d.createdBy),
        }))
      );
    });

    subscribe('studentPointSummaries', collection(db, 'studentPointSummaries'), (docs) => {
      setPointSummaries(
        docs.map((d) => ({
          id: String(d.id),
          studentId: String(d.studentId),
          academicYearId: String(d.academicYearId),
          semesterId: String(d.semesterId),
          classId: d.classId ? String(d.classId) : undefined,
          semesterPoints: Number(d.semesterPoints),
          yearPoints: Number(d.yearPoints),
          historicalPoints: Number(d.historicalPoints),
          violationCount: Number(d.violationCount),
          reconciledAt: d.reconciledAt ? tsToIso(d.reconciledAt) : undefined,
          updatedAt: tsToIso(d.updatedAt),
        }))
      );
    });

    // Super Admin only collections
    if (role === 'super_admin') {
      subscribe('users', collection(db, 'users'), (docs) => {
        setUsers(
          docs.map((d) => ({
            uid: String(d.uid),
            email: String(d.email),
            displayName: String(d.displayName),
            role: d.role as UserRole,
            teacherId: d.teacherId ? String(d.teacherId) : undefined,
            assignedClassIds: Array.isArray(d.assignedClassIds) ? (d.assignedClassIds as string[]) : [],
            dashboardPreferences:
              d.dashboardPreferences && typeof d.dashboardPreferences === 'object'
                ? (d.dashboardPreferences as Partial<DashboardWidgetPreferences>)
                : undefined,
            isActive: Boolean(d.isActive),
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          }))
        );
      });

      subscribe('userInvites', collection(db, 'userInvites'), (docs) => {
        setUserInvites(
          docs.map((d) => ({
            id: String(d.id),
            email: d.email ? String(d.email) : undefined,
            displayName: String(d.displayName),
            role: d.role as UserRole,
            teacherId: d.teacherId ? String(d.teacherId) : undefined,
            assignedClassIds: Array.isArray(d.assignedClassIds) ? (d.assignedClassIds as string[]) : [],
            isActive: Boolean(d.isActive),
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          }))
        );
      });

      subscribe('promotionTransactions', collection(db, 'promotionTransactions'), (docs) => {
        setPromotionTransactions(
          docs.map((d) => ({
            id: String(d.id),
            type: d.type as PromotionTransaction['type'],
            sourceAcademicYearId: String(d.sourceAcademicYearId),
            targetAcademicYearId: String(d.targetAcademicYearId),
            sourceClassId: d.sourceClassId ? String(d.sourceClassId) : undefined,
            targetClassId: d.targetClassId ? String(d.targetClassId) : undefined,
            studentIds: Array.isArray(d.studentIds) ? (d.studentIds as string[]) : [],
            itemCount: Number(d.itemCount),
            status: d.status as PromotionTransaction['status'],
            notes: d.notes ? String(d.notes) : undefined,
            executedBy: String(d.executedBy),
            executedByName: d.executedByName ? String(d.executedByName) : undefined,
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          }))
        );
      });

      subscribe('auditLogs', collection(db, 'auditLogs'), (docs) => {
        setAuditLogs(
          docs
            .map((d) => ({
              id: String(d.id),
              action: String(d.action),
              module: String(d.module),
              targetId: d.targetId ? String(d.targetId) : undefined,
              targetLabel: d.targetLabel ? String(d.targetLabel) : undefined,
              actorUserId: String(d.actorUserId),
              actorName: String(d.actorName),
              actorRole: String(d.actorRole),
              details: String(d.details),
              createdAt: tsToIso(d.createdAt),
            }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      });
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [appMode, authReady, currentUser]);

  // Write Audit Log helper
  const recordAuditLog = useCallback(
    async (
      action: string,
      module: string,
      details: string,
      targetId?: string,
      targetLabel?: string
    ) => {
      if (!currentUser) return;
      const logId = makeId('log');
      if (appMode === 'sandbox') {
        const log: AuditLog = {
          id: logId,
          action,
          module,
          targetId,
          targetLabel,
          actorUserId: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          details,
          createdAt: new Date().toISOString(),
        };
        updateSandboxStore((prev) => ({
          ...prev,
          auditLogs: [log, ...prev.auditLogs],
        }));
      } else if (appMode === 'firebase') {
        try {
          const payload: Record<string, unknown> = {
            id: logId,
            action: action.slice(0, 80),
            module: module.slice(0, 80),
            actorUserId: currentUser.uid,
            actorName: currentUser.displayName.slice(0, 150),
            actorRole: currentUser.role,
            details: details.slice(0, 1000),
            createdAt: serverTimestamp(),
          };
          if (targetId) payload.targetId = targetId.slice(0, 128);
          if (targetLabel) payload.targetLabel = targetLabel.slice(0, 200);
          await setDoc(doc(db, 'auditLogs', logId), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `auditLogs/${logId}`);
        }
      }
    },
    [appMode, currentUser, updateSandboxStore]
  );

  // Compute live points map from source violation records
  const pointsMap = useMemo(
    () => computeStudentPointsMap(students, violationRecords, schoolSettings, semesters),
    [students, violationRecords, schoolSettings, semesters]
  );

  // Ensure activeMenu stays valid when currentUser changes
  useEffect(() => {
    if (currentUser && !canAccessMenu(currentUser.role, activeMenu)) {
      setActiveMenuState('dashboard');
    }
  }, [currentUser, activeMenu]);

  // Auth Actions
  const loginWithRoleCredentials = useCallback(
    async (payload: {
      identifier: string;
      password: string;
      role?: UserRole;
      mode?: 'firebase' | 'local';
    }): Promise<{ ok: boolean; error?: string; needsEmailProviderSetup?: boolean }> => {
      const normalizedId = payload.identifier.trim().toLowerCase();
      const rawPassword = payload.password;

      if (!normalizedId || !rawPassword) {
        const msg = 'Harap isi username/email dan password.';
        notify('error', msg);
        return { ok: false, error: msg };
      }

      // Check built-in role credentials for username -> email mapping & role verification
      const matchedCred = ROLE_DEFAULT_CREDENTIALS.find(
        (c) =>
          c.username.toLowerCase() === normalizedId ||
          c.email.toLowerCase() === normalizedId
      );

      if (matchedCred && payload.role && matchedCred.role !== payload.role) {
        const msg = `Akun "${payload.identifier.trim()}" terdaftar sebagai ${ROLE_LABELS[matchedCred.role]}, bukan ${ROLE_LABELS[payload.role]}.`;
        notify('error', msg);
        return { ok: false, error: msg };
      }

      // Optional explicit local fallback mode
      if (payload.mode === 'local') {
        if (!matchedCred) {
          const msg = 'Mode lokal hanya tersedia untuk 4 akun peran bawaan.';
          notify('error', msg);
          return { ok: false, error: msg };
        }
        if (rawPassword !== matchedCred.defaultPassword) {
          const msg = 'Password tidak sesuai untuk akun peran ini.';
          notify('error', msg);
          return { ok: false, error: msg };
        }
        const store = loadSandboxStore();
        const found =
          store.users.find(
            (u) =>
              u.uid === matchedCred.uid ||
              u.email.toLowerCase() === matchedCred.email.toLowerCase()
          ) ||
          SANDBOX_USERS.find((u) => u.uid === matchedCred.uid) ||
          SANDBOX_USERS[0];

        setAppMode('sandbox');
        setPendingActivationEmail(null);
        setCurrentUser(found);
        applySandboxStore(store);
        setAuthReady(true);
        if (!canAccessMenu(found.role, activeMenu)) {
          setActiveMenuState('dashboard');
        }
        notify('success', `Masuk ke Mode Lokal sebagai ${found.displayName}.`);
        return { ok: true };
      }

      // Default: Connect directly to Firebase Auth & Cloud Firestore
      const targetEmail = matchedCred
        ? matchedCred.email
        : normalizedId.includes('@')
        ? normalizedId
        : '';

      if (!targetEmail) {
        const notFoundMsg =
          'Username tidak dikenali. Gunakan username peran (superadmin/kesiswaan/guru/walikelas) atau alamat email Firebase yang valid.';
        notify('error', notFoundMsg);
        return { ok: false, error: notFoundMsg };
      }

      try {
        setAppMode('firebase');
        await signInWithEmailAndPassword(auth, targetEmail, rawPassword);
        notify('success', 'Berhasil terhubung ke database Firebase.');
        return { ok: true };
      } catch (error) {
        const code = (error as { code?: string })?.code || '';

        // Auto-create built-in role account in Firebase Auth on first login
        if (
          matchedCred &&
          rawPassword === matchedCred.defaultPassword &&
          (code === 'auth/user-not-found' || code === 'auth/invalid-credential')
        ) {
          try {
            await createUserWithEmailAndPassword(
              auth,
              matchedCred.email,
              matchedCred.defaultPassword
            );
            notify(
              'success',
              `Akun Firebase ${matchedCred.displayName} berhasil dibuat & terhubung.`
            );
            return { ok: true };
          } catch (createError) {
            const createCode = (createError as { code?: string })?.code || '';
            setAppMode(null);
            if (createCode === 'auth/operation-not-allowed') {
              const msg =
                'Provider Email/Password belum diaktifkan di Firebase Console.';
              notify('error', msg);
              return { ok: false, error: msg, needsEmailProviderSetup: true };
            }
            if (createCode === 'auth/email-already-in-use') {
              const msg = 'Password tidak sesuai dengan akun Firebase yang sudah terdaftar.';
              notify('error', msg);
              return { ok: false, error: msg };
            }
            const msg = 'Gagal menginisialisasi akun di Firebase Auth.';
            notify('error', msg);
            return { ok: false, error: msg };
          }
        }

        setAppMode(null);
        if (code === 'auth/operation-not-allowed') {
          const msg = 'Provider Email/Password belum diaktifkan di Firebase Console.';
          notify('error', msg);
          return { ok: false, error: msg, needsEmailProviderSetup: true };
        }
        if (
          code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found'
        ) {
          const msg = 'Email atau password tidak sesuai.';
          notify('error', msg);
          return { ok: false, error: msg };
        }
        const msg = 'Gagal terhubung ke Firebase Auth. Periksa koneksi internet Anda.';
        notify('error', msg);
        return { ok: false, error: msg };
      }
    },
    [activeMenu, applySandboxStore, notify]
  );

  const logout = useCallback(async () => {
    if (appMode === 'firebase') {
      await signOut(auth);
    }
    setCurrentUser(null);
    setPendingActivationEmail(null);
    setAppMode(null);
    setActiveMenuState('dashboard');
    setSelectedStudentId(null);
  }, [appMode]);

  const resetSandboxData = useCallback(() => {
    localStorage.removeItem(SANDBOX_STORAGE_KEY);
    const fresh = loadSandboxStore();
    applySandboxStore(fresh);
    notify('success', 'Data simulasi lokal telah dikembalikan ke kondisi awal.');
  }, [applySandboxStore, notify]);

  const setActiveMenu = useCallback(
    (menu: NavMenuId) => {
      if (currentUser && !canAccessMenu(currentUser.role, menu)) {
        notify('error', 'Anda tidak memiliki hak akses untuk membuka menu tersebut.');
        return;
      }
      setActiveMenuState(menu);
    },
    [currentUser, notify]
  );

  const openStudentProfile = useCallback((studentId: string) => {
    setSelectedStudentId(studentId);
    setActiveMenuState('profil-siswa');
  }, []);

  const openQuickInputForStudent = useCallback((studentId: string) => {
    setQuickInputStudentId(studentId);
    setActiveMenuState('transaksi-input');
  }, []);

  const clearQuickInputStudentId = useCallback(() => {
    setQuickInputStudentId(null);
  }, []);

  // Seed Firestore Initial Data (Super Admin action)
  const seedFirestoreInitialData = useCallback(async () => {
    if (appMode !== 'firebase' || !currentUser || currentUser.role !== 'super_admin') return;
    const seed = createInitialSeedData(currentUser.uid);
    try {
      // Phase 1: Master & core reference documents (must exist before transactional references)
      const masterBatch = writeBatch(db);
      masterBatch.set(doc(db, 'schoolSettings', 'main'), {
        ...seed.schoolSettings,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });

      for (const ay of seed.academicYears) {
        masterBatch.set(doc(db, 'academicYears', ay.id), {
          ...ay,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const sem of seed.semesters) {
        masterBatch.set(doc(db, 'semesters', sem.id), {
          ...sem,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const tch of seed.teachers) {
        masterBatch.set(doc(db, 'teachers', tch.id), {
          ...tch,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const cls of seed.classes) {
        const cPayload = { ...cls };
        delete cPayload.homeroomTeacherUid;
        masterBatch.set(doc(db, 'classes', cls.id), {
          ...cPayload,
          homeroomTeacherUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const stu of seed.students) {
        const sPayload = { ...stu };
        delete sPayload.homeroomTeacherUid;
        masterBatch.set(doc(db, 'students', stu.id), {
          ...sPayload,
          homeroomTeacherUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const ch of seed.classHistories) {
        masterBatch.set(doc(db, 'studentClassHistory', ch.id), {
          ...ch,
          createdBy: currentUser.uid,
          createdAt: serverTimestamp(),
        });
      }
      for (const vm of seed.violationsMaster) {
        masterBatch.set(doc(db, 'violationsMaster', vm.id), {
          ...vm,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await masterBatch.commit();

      // Phase 2: Violation & coaching records referencing committed students & violationsMaster
      const txBatch = writeBatch(db);
      for (const vr of seed.violationRecords) {
        txBatch.set(doc(db, 'violationRecords', vr.id), {
          ...vr,
          recorderUserId: currentUser.uid,
          homeroomTeacherUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const cr of seed.coachingRecords) {
        txBatch.set(doc(db, 'coachingRecords', cr.id), {
          ...cr,
          coachUserId: currentUser.uid,
          homeroomTeacherUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await txBatch.commit();

      await recordAuditLog(
        'INISIALISASI_DATA_FIRESTORE',
        'Pengaturan',
        'Memuat data awal sekolah (tahun pelajaran, kelas, guru, siswa, master pelanggaran, dan contoh transaksi) ke Firestore.',
        'main',
        seed.schoolSettings.schoolName
      );
      notify('success', 'Data awal sekolah berhasil disimpan ke database Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch-seed');
    }
  }, [appMode, currentUser, notify, recordAuditLog]);

  // Student CRUD
  const saveStudent = useCallback(
    async (data: Partial<Student> & { id?: string }, isNew: boolean) => {
      if (!currentUser) return;
      const targetClass = classes.find((c) => c.id === data.currentClassId);
      const id = isNew ? makeId('stu') : String(data.id);
      const now = new Date().toISOString();

      const studentObj: Student = {
        id,
        nis: String(data.nis || '').trim(),
        ...(data.nisn?.trim() ? { nisn: data.nisn.trim() } : {}),
        fullName: String(data.fullName || '').trim(),
        gender: (data.gender as 'L' | 'P') || 'L',
        ...(data.address?.trim() ? { address: data.address.trim() } : {}),
        currentClassId: targetClass?.id || String(data.currentClassId || ''),
        currentClassName: targetClass?.name || String(data.currentClassName || ''),
        homeroomTeacherUid: targetClass?.homeroomTeacherUid || '',
        entryYear: Number(data.entryYear) || new Date().getFullYear(),
        status: data.status || 'Aktif',
        createdAt: isNew ? now : data.createdAt || now,
        updatedAt: now,
        updatedBy: currentUser.uid,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => {
          const nextStudents = isNew
            ? [studentObj, ...prev.students]
            : prev.students.map((s) => (s.id === id ? studentObj : s));
          const nextHistories = isNew
            ? [
                {
                  id: makeId('ch'),
                  studentId: id,
                  studentNis: studentObj.nis,
                  studentName: studentObj.fullName,
                  academicYearId: prev.schoolSettings.activeAcademicYearId,
                  academicYearName: prev.schoolSettings.activeAcademicYearName,
                  classId: studentObj.currentClassId,
                  className: studentObj.currentClassName,
                  gradeLevel: targetClass?.gradeLevel || 'X',
                  status: 'Aktif' as const,
                  createdAt: now,
                  createdBy: currentUser.uid,
                },
                ...prev.classHistories,
              ]
            : prev.classHistories;
          return { ...prev, students: nextStudents, classHistories: nextHistories };
        });
      } else {
        try {
          const payload: Record<string, unknown> = {
            id: studentObj.id,
            nis: studentObj.nis,
            fullName: studentObj.fullName,
            gender: studentObj.gender,
            currentClassId: studentObj.currentClassId,
            currentClassName: studentObj.currentClassName,
            entryYear: studentObj.entryYear,
            status: studentObj.status,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          };
          if (studentObj.address) {
            payload.address = studentObj.address;
          }
          if (studentObj.nisn) {
            payload.nisn = studentObj.nisn;
          }
          if (studentObj.homeroomTeacherUid) {
            payload.homeroomTeacherUid = studentObj.homeroomTeacherUid;
          }

          if (isNew) {
            payload.createdAt = serverTimestamp();
            const batch = writeBatch(db);
            batch.set(doc(db, 'students', id), payload);
            const chId = makeId('ch');
            batch.set(doc(db, 'studentClassHistory', chId), {
              id: chId,
              studentId: id,
              studentNis: studentObj.nis,
              studentName: studentObj.fullName,
              academicYearId: schoolSettings.activeAcademicYearId,
              academicYearName: schoolSettings.activeAcademicYearName,
              classId: studentObj.currentClassId,
              className: studentObj.currentClassName,
              gradeLevel: targetClass?.gradeLevel || 'X',
              status: 'Aktif',
              createdAt: serverTimestamp(),
              createdBy: currentUser.uid,
            });
            await batch.commit();
          } else {
            await updateDoc(doc(db, 'students', id), payload);
          }
        } catch (err) {
          handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `students/${id}`);
        }
      }

      await recordAuditLog(
        isNew ? 'TAMBAH_SISWA' : 'UBAH_SISWA',
        'Data Siswa',
        `${isNew ? 'Menambahkan' : 'Memperbarui'} data siswa ${studentObj.fullName} (NIS: ${studentObj.nis}, Kelas: ${studentObj.currentClassName}).`,
        id,
        studentObj.fullName
      );
      notify('success', `Data siswa ${studentObj.fullName} berhasil disimpan.`);
    },
    [appMode, classes, currentUser, notify, recordAuditLog, schoolSettings, updateSandboxStore]
  );

  const bulkImportStudents = useCallback(
    async (rows: Omit<Student, 'id' | 'createdAt' | 'updatedAt'>[]) => {
      if (!currentUser) return { added: 0, skipped: 0 };
      const existingNis = new Set(students.map((s) => s.nis.trim()));
      const validNew: Student[] = [];
      let skipped = 0;
      const now = new Date().toISOString();

      for (const row of rows) {
        const nis = row.nis.trim();
        if (!nis || !row.fullName.trim() || existingNis.has(nis)) {
          skipped += 1;
          continue;
        }
        existingNis.add(nis);
        const cls = classes.find(
          (c) => c.id === row.currentClassId || c.name.toLowerCase() === row.currentClassName.toLowerCase()
        );
        validNew.push({
          ...row,
          id: makeId('stu'),
          nis,
          currentClassId: cls?.id || row.currentClassId,
          currentClassName: cls?.name || row.currentClassName,
          homeroomTeacherUid: cls?.homeroomTeacherUid || '',
          createdAt: now,
          updatedAt: now,
          updatedBy: currentUser.uid,
        });
      }

      if (validNew.length === 0) {
        return { added: 0, skipped };
      }

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          students: [...validNew, ...prev.students],
          classHistories: [
            ...validNew.map((s) => ({
              id: makeId('ch'),
              studentId: s.id,
              studentNis: s.nis,
              studentName: s.fullName,
              academicYearId: prev.schoolSettings.activeAcademicYearId,
              academicYearName: prev.schoolSettings.activeAcademicYearName,
              classId: s.currentClassId,
              className: s.currentClassName,
              gradeLevel: (s.currentClassName.startsWith('XII')
                ? 'XII'
                : s.currentClassName.startsWith('XI')
                ? 'XI'
                : 'X') as 'X' | 'XI' | 'XII',
              status: 'Aktif' as const,
              createdAt: now,
              createdBy: currentUser.uid,
            })),
            ...prev.classHistories,
          ],
        }));
      } else {
        try {
          const batch = writeBatch(db);
          for (const s of validNew) {
            const payload: Record<string, unknown> = {
              id: s.id,
              nis: s.nis,
              fullName: s.fullName,
              gender: s.gender,
              currentClassId: s.currentClassId,
              currentClassName: s.currentClassName,
              entryYear: s.entryYear,
              status: s.status,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              updatedBy: currentUser.uid,
            };
            if (s.address) payload.address = s.address;
            if (s.nisn) payload.nisn = s.nisn;
            if (s.homeroomTeacherUid) payload.homeroomTeacherUid = s.homeroomTeacherUid;
            batch.set(doc(db, 'students', s.id), payload);
            const chId = makeId('ch');
            batch.set(doc(db, 'studentClassHistory', chId), {
              id: chId,
              studentId: s.id,
              studentNis: s.nis,
              studentName: s.fullName,
              academicYearId: schoolSettings.activeAcademicYearId,
              academicYearName: schoolSettings.activeAcademicYearName,
              classId: s.currentClassId,
              className: s.currentClassName,
              gradeLevel: s.currentClassName.startsWith('XII')
                ? 'XII'
                : s.currentClassName.startsWith('XI')
                ? 'XI'
                : 'X',
              status: 'Aktif',
              createdAt: serverTimestamp(),
              createdBy: currentUser.uid,
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'students-bulk-import');
        }
      }

      await recordAuditLog(
        'IMPORT_SISWA_MASSAL',
        'Data Siswa',
        `Mengimpor ${validNew.length} siswa baru dari Excel (${skipped} baris duplikat/tidak valid dilewati).`
      );
      return { added: validNew.length, skipped };
    },
    [appMode, classes, currentUser, recordAuditLog, schoolSettings, students, updateSandboxStore]
  );

  const toggleStudentStatus = useCallback(
    async (student: Student, newStatus: Student['status']) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          students: prev.students.map((s) =>
            s.id === student.id ? { ...s, status: newStatus, updatedAt: now, updatedBy: currentUser.uid } : s
          ),
        }));
      } else {
        try {
          await updateDoc(doc(db, 'students', student.id), {
            status: newStatus,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `students/${student.id}`);
        }
      }
      await recordAuditLog(
        'UBAH_STATUS_SISWA',
        'Data Siswa',
        `Mengubah status siswa ${student.fullName} menjadi ${newStatus}.`,
        student.id,
        student.fullName
      );
      notify('success', `Status siswa ${student.fullName} diperbarui menjadi ${newStatus}.`);
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  // Teacher CRUD
  const saveTeacher = useCallback(
    async (data: Partial<Teacher>, isNew: boolean) => {
      if (!currentUser) return;
      const id = isNew ? makeId('tch') : String(data.id);
      const now = new Date().toISOString();
      const existingTeacher = !isNew ? teachers.find((t) => t.id === id) : undefined;
      const hasExplicitHomeroom = data.homeroomClassId !== undefined;
      const homeroomClassId = hasExplicitHomeroom
        ? data.homeroomClassId || ''
        : existingTeacher?.homeroomClassId || '';
      const matchedUser = users.find((u) => u.teacherId === id);

      const teacher: Teacher = {
        id,
        nip: data.nip?.trim() || '',
        fullName: String(data.fullName || '').trim(),
        canInputViolation: data.canInputViolation ?? true,
        homeroomClassId,
        isActive: data.isActive ?? true,
        createdAt: isNew ? now : data.createdAt || now,
        updatedAt: now,
        updatedBy: currentUser.uid,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          teachers: isNew
            ? [teacher, ...prev.teachers]
            : prev.teachers.map((t) => (t.id === id ? teacher : t)),
          classes: prev.classes.map((c) => {
            if (!hasExplicitHomeroom) {
              if (c.homeroomTeacherId === teacher.id) {
                return {
                  ...c,
                  homeroomTeacherName: teacher.fullName,
                  updatedAt: now,
                };
              }
              return c;
            }
            if (homeroomClassId && c.id === homeroomClassId) {
              return {
                ...c,
                homeroomTeacherId: teacher.id,
                homeroomTeacherName: teacher.fullName,
                homeroomTeacherUid: matchedUser?.uid || c.homeroomTeacherUid || '',
                updatedAt: now,
              };
            }
            if (c.homeroomTeacherId === teacher.id && c.id !== homeroomClassId) {
              return {
                ...c,
                homeroomTeacherId: '',
                homeroomTeacherName: '',
                homeroomTeacherUid: '',
                updatedAt: now,
              };
            }
            return c;
          }),
        }));
      } else {
        try {
          const payload: Record<string, unknown> = {
            id: teacher.id,
            nip: teacher.nip || '',
            fullName: teacher.fullName,
            canInputViolation: teacher.canInputViolation,
            homeroomClassId: teacher.homeroomClassId || '',
            isActive: teacher.isActive,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          };

          const batch = writeBatch(db);
          if (isNew) {
            payload.createdAt = serverTimestamp();
            batch.set(doc(db, 'teachers', id), payload);
          } else {
            batch.update(doc(db, 'teachers', id), payload);
          }

          for (const c of classes) {
            if (!hasExplicitHomeroom) {
              if (c.homeroomTeacherId === teacher.id) {
                batch.update(doc(db, 'classes', c.id), {
                  homeroomTeacherName: teacher.fullName,
                  updatedAt: serverTimestamp(),
                });
              }
              continue;
            }
            if (homeroomClassId && c.id === homeroomClassId) {
              const clsUpdate: Record<string, unknown> = {
                homeroomTeacherId: teacher.id,
                homeroomTeacherName: teacher.fullName,
                updatedAt: serverTimestamp(),
              };
              if (matchedUser?.uid) clsUpdate.homeroomTeacherUid = matchedUser.uid;
              batch.update(doc(db, 'classes', c.id), clsUpdate);
            } else if (c.homeroomTeacherId === teacher.id && c.id !== homeroomClassId) {
              batch.update(doc(db, 'classes', c.id), {
                homeroomTeacherId: '',
                homeroomTeacherName: '',
                homeroomTeacherUid: '',
                updatedAt: serverTimestamp(),
              });
            }
          }

          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `teachers/${id}`);
        }
      }
      await recordAuditLog(
        isNew ? 'TAMBAH_GURU' : 'UBAH_GURU',
        'Data Guru',
        `${isNew ? 'Menambahkan' : 'Memperbarui'} data guru ${teacher.fullName}.`,
        id,
        teacher.fullName
      );
      notify('success', `Data guru ${teacher.fullName} berhasil disimpan.`);
    },
    [appMode, classes, currentUser, notify, recordAuditLog, teachers, updateSandboxStore, users]
  );

  const bulkImportTeachers = useCallback(
    async (
      rows: Array<{
        nip?: string;
        fullName: string;
        canInputViolation?: boolean;
        homeroomClassName?: string;
        isActive?: boolean;
      }>
    ) => {
      if (!currentUser) return { added: 0, skipped: rows.length };
      const existingNips = new Set(
        teachers.map((t) => (t.nip || '').trim().toLowerCase()).filter(Boolean)
      );
      const existingNames = new Set(
        teachers.map((t) => t.fullName.trim().toLowerCase()).filter(Boolean)
      );
      const assignedClassIdsInBatch = new Set<string>();
      const validNew: Teacher[] = [];
      const classUpdates = new Map<
        string,
        { homeroomTeacherId: string; homeroomTeacherName: string; homeroomTeacherUid: string }
      >();
      const displacedTeacherIds = new Set<string>();
      let skipped = 0;
      const now = new Date().toISOString();

      for (const row of rows) {
        const fullName = String(row.fullName || '').trim().slice(0, 150);
        const nip = String(row.nip || '').trim().slice(0, 40);
        if (fullName.length < 2) {
          skipped += 1;
          continue;
        }
        const nipKey = nip.toLowerCase();
        const nameKey = fullName.toLowerCase();
        if ((nipKey && existingNips.has(nipKey)) || existingNames.has(nameKey)) {
          skipped += 1;
          continue;
        }
        if (nipKey) existingNips.add(nipKey);
        existingNames.add(nameKey);

        const rawClassName = String(row.homeroomClassName || '').trim().toLowerCase();
        const matchedClass = rawClassName
          ? classes.find((c) => c.name.trim().toLowerCase() === rawClassName)
          : undefined;
        let homeroomClassId = '';
        if (matchedClass && !assignedClassIdsInBatch.has(matchedClass.id)) {
          homeroomClassId = matchedClass.id;
          assignedClassIdsInBatch.add(matchedClass.id);
        }

        const newId = makeId('tch');
        const teacher: Teacher = {
          id: newId,
          nip,
          fullName,
          canInputViolation: row.canInputViolation ?? true,
          homeroomClassId,
          isActive: row.isActive ?? true,
          createdAt: now,
          updatedAt: now,
          updatedBy: currentUser.uid,
        };
        validNew.push(teacher);

        if (matchedClass && homeroomClassId === matchedClass.id) {
          if (matchedClass.homeroomTeacherId) {
            displacedTeacherIds.add(matchedClass.homeroomTeacherId);
          }
          classUpdates.set(matchedClass.id, {
            homeroomTeacherId: teacher.id,
            homeroomTeacherName: teacher.fullName,
            homeroomTeacherUid: '',
          });
        }
      }

      if (validNew.length === 0) {
        return { added: 0, skipped };
      }

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          teachers: [
            ...validNew,
            ...prev.teachers.map((t) =>
              displacedTeacherIds.has(t.id) ? { ...t, homeroomClassId: '', updatedAt: now } : t
            ),
          ],
          classes: prev.classes.map((c) => {
            const upd = classUpdates.get(c.id);
            return upd ? { ...c, ...upd, updatedAt: now } : c;
          }),
        }));
      } else {
        try {
          type PendingOp =
            | { type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
            | { type: 'update'; ref: ReturnType<typeof doc>; data: Record<string, unknown> };
          const ops: PendingOp[] = [];

          for (const t of validNew) {
            ops.push({
              type: 'set',
              ref: doc(db, 'teachers', t.id),
              data: {
                id: t.id,
                nip: t.nip || '',
                fullName: t.fullName,
                canInputViolation: t.canInputViolation,
                homeroomClassId: t.homeroomClassId || '',
                isActive: t.isActive,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                updatedBy: currentUser.uid,
              },
            });
          }

          for (const [clsId, upd] of classUpdates.entries()) {
            ops.push({
              type: 'update',
              ref: doc(db, 'classes', clsId),
              data: {
                ...upd,
                updatedAt: serverTimestamp(),
              },
            });
          }

          for (const oldTeacherId of displacedTeacherIds) {
            ops.push({
              type: 'update',
              ref: doc(db, 'teachers', oldTeacherId),
              data: {
                homeroomClassId: '',
                updatedAt: serverTimestamp(),
                updatedBy: currentUser.uid,
              },
            });
          }

          const CHUNK_SIZE = 400;
          for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
            const batch = writeBatch(db);
            for (const op of ops.slice(i, i + CHUNK_SIZE)) {
              if (op.type === 'set') {
                batch.set(op.ref, op.data);
              } else {
                batch.update(op.ref, op.data);
              }
            }
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'teachers-bulk-import');
        }
      }

      await recordAuditLog(
        'IMPORT_GURU_MASSAL',
        'Data Guru',
        `Mengimpor ${validNew.length} data guru & wali kelas dari Excel (${skipped} baris duplikat/tidak valid dilewati).`
      );
      return { added: validNew.length, skipped };
    },
    [appMode, classes, currentUser, recordAuditLog, teachers, updateSandboxStore]
  );

  // Class CRUD
  const saveClass = useCallback(
    async (data: Partial<SchoolClass>, isNew: boolean) => {
      if (!currentUser) return;
      const id = isNew ? makeId('cls') : String(data.id);
      const now = new Date().toISOString();
      const homeroomTeacher = teachers.find((t) => t.id === data.homeroomTeacherId);
      const matchedUser = users.find(
        (u) =>
          u.teacherId === homeroomTeacher?.id ||
          (homeroomTeacher?.email && u.email === homeroomTeacher.email)
      );

      const cls: SchoolClass = {
        id,
        name: String(data.name || '').trim(),
        gradeLevel: (data.gradeLevel as SchoolClass['gradeLevel']) || 'X',
        academicYearId: data.academicYearId || schoolSettings.activeAcademicYearId,
        homeroomTeacherId: homeroomTeacher?.id || '',
        homeroomTeacherName: homeroomTeacher?.fullName || '',
        homeroomTeacherUid: matchedUser?.uid || data.homeroomTeacherUid || '',
        isActive: data.isActive ?? true,
        createdAt: isNew ? now : data.createdAt || now,
        updatedAt: now,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          classes: isNew
            ? [cls, ...prev.classes]
            : prev.classes.map((c) => (c.id === id ? cls : c)),
          teachers: prev.teachers.map((t) => {
            if (cls.homeroomTeacherId && t.id === cls.homeroomTeacherId) {
              return { ...t, homeroomClassId: cls.id, updatedAt: now };
            }
            if (t.homeroomClassId === cls.id && t.id !== cls.homeroomTeacherId) {
              return { ...t, homeroomClassId: '', updatedAt: now };
            }
            return t;
          }),
        }));
      } else {
        try {
          const payload: Record<string, unknown> = {
            id: cls.id,
            name: cls.name,
            gradeLevel: cls.gradeLevel,
            academicYearId: cls.academicYearId,
            homeroomTeacherId: cls.homeroomTeacherId || '',
            homeroomTeacherName: cls.homeroomTeacherName || '',
            isActive: cls.isActive,
            updatedAt: serverTimestamp(),
          };
          if (cls.homeroomTeacherUid) payload.homeroomTeacherUid = cls.homeroomTeacherUid;

          const batch = writeBatch(db);
          if (isNew) {
            payload.createdAt = serverTimestamp();
            batch.set(doc(db, 'classes', id), payload);
          } else {
            batch.update(doc(db, 'classes', id), payload);
          }

          for (const t of teachers) {
            if (cls.homeroomTeacherId && t.id === cls.homeroomTeacherId) {
              batch.update(doc(db, 'teachers', t.id), {
                homeroomClassId: cls.id,
                updatedAt: serverTimestamp(),
              });
            } else if (t.homeroomClassId === cls.id && t.id !== cls.homeroomTeacherId) {
              batch.update(doc(db, 'teachers', t.id), {
                homeroomClassId: '',
                updatedAt: serverTimestamp(),
              });
            }
          }

          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `classes/${id}`);
        }
      }
      await recordAuditLog(
        isNew ? 'TAMBAH_KELAS' : 'UBAH_KELAS',
        'Data Kelas',
        `${isNew ? 'Menambahkan' : 'Memperbarui'} kelas ${cls.name} (Wali Kelas: ${cls.homeroomTeacherName || '-'}).`,
        id,
        cls.name
      );
      notify('success', `Data kelas ${cls.name} berhasil disimpan.`);
    },
    [appMode, currentUser, notify, recordAuditLog, schoolSettings.activeAcademicYearId, teachers, updateSandboxStore, users]
  );

  const bulkImportClasses = useCallback(
    async (
      rows: Array<{
        name: string;
        gradeLevel?: string;
        academicYearName?: string;
        homeroomTeacherName?: string;
        isActive?: boolean;
      }>
    ): Promise<{ added: number; skipped: number }> => {
      if (!currentUser) return { added: 0, skipped: rows.length };
      const now = new Date().toISOString();
      const existingNames = new Set(classes.map((c) => c.name.trim().toLowerCase()));

      const validNew: SchoolClass[] = [];
      const teacherClassMap = new Map<string, string>();
      const assignedTeacherIdsInBatch = new Set<string>();
      const displacedClassIds = new Set<string>();
      let skipped = 0;

      const normalizeGradeLevel = (
        rawGrade: string | undefined,
        className: string
      ): SchoolClass['gradeLevel'] => {
        const g = (rawGrade || '').trim().toUpperCase();
        if (g === 'X' || g === '10') return 'X';
        if (g === 'XI' || g === '11') return 'XI';
        if (g === 'XII' || g === '12') return 'XII';
        const upperName = className.trim().toUpperCase();
        if (upperName.startsWith('XII') || upperName.startsWith('12')) return 'XII';
        if (upperName.startsWith('XI') || upperName.startsWith('11')) return 'XI';
        return 'X';
      };

      const defaultYearId =
        schoolSettings.activeAcademicYearId || academicYears[0]?.id || 'ay-2025-2026';

      for (const row of rows) {
        const name = String(row.name || '').trim().slice(0, 50);
        if (!name) {
          skipped += 1;
          continue;
        }
        const nameKey = name.toLowerCase();
        if (existingNames.has(nameKey)) {
          skipped += 1;
          continue;
        }
        existingNames.add(nameKey);

        const gradeLevel = normalizeGradeLevel(row.gradeLevel, name);
        const yearQuery = String(row.academicYearName || '').trim().toLowerCase();
        const matchedYear = yearQuery
          ? academicYears.find(
              (ay) =>
                ay.name.trim().toLowerCase() === yearQuery ||
                ay.id.trim().toLowerCase() === yearQuery
            )
          : undefined;
        const academicYearId = matchedYear?.id || defaultYearId;

        const teacherQuery = String(row.homeroomTeacherName || '').trim().toLowerCase();
        const matchedTeacher = teacherQuery
          ? teachers.find(
              (t) =>
                t.fullName.trim().toLowerCase() === teacherQuery ||
                (t.nip && t.nip.trim().toLowerCase() === teacherQuery)
            )
          : undefined;

        let homeroomTeacherId = '';
        let homeroomTeacherName = '';
        let homeroomTeacherUid = '';

        if (matchedTeacher && !assignedTeacherIdsInBatch.has(matchedTeacher.id)) {
          assignedTeacherIdsInBatch.add(matchedTeacher.id);
          homeroomTeacherId = matchedTeacher.id;
          homeroomTeacherName = matchedTeacher.fullName;
          const matchedUser = users.find(
            (u) =>
              u.teacherId === matchedTeacher.id ||
              (matchedTeacher.email && u.email === matchedTeacher.email)
          );
          homeroomTeacherUid = matchedUser?.uid || '';
          if (matchedTeacher.homeroomClassId) {
            displacedClassIds.add(matchedTeacher.homeroomClassId);
          }
        }

        const newId = makeId('cls');
        const cls: SchoolClass = {
          id: newId,
          name,
          gradeLevel,
          academicYearId,
          homeroomTeacherId,
          homeroomTeacherName,
          homeroomTeacherUid,
          isActive: row.isActive ?? true,
          createdAt: now,
          updatedAt: now,
        };
        validNew.push(cls);

        if (homeroomTeacherId) {
          teacherClassMap.set(homeroomTeacherId, cls.id);
        }
      }

      if (validNew.length === 0) {
        return { added: 0, skipped };
      }

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          classes: [
            ...validNew,
            ...prev.classes.map((c) =>
              displacedClassIds.has(c.id)
                ? {
                    ...c,
                    homeroomTeacherId: '',
                    homeroomTeacherName: '',
                    homeroomTeacherUid: '',
                    updatedAt: now,
                  }
                : c
            ),
          ],
          teachers: prev.teachers.map((t) => {
            const newClassId = teacherClassMap.get(t.id);
            return newClassId ? { ...t, homeroomClassId: newClassId, updatedAt: now } : t;
          }),
        }));
      } else {
        try {
          type PendingOp =
            | { type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
            | { type: 'update'; ref: ReturnType<typeof doc>; data: Record<string, unknown> };
          const ops: PendingOp[] = [];

          for (const cls of validNew) {
            const payload: Record<string, unknown> = {
              id: cls.id,
              name: cls.name,
              gradeLevel: cls.gradeLevel,
              academicYearId: cls.academicYearId,
              homeroomTeacherId: cls.homeroomTeacherId || '',
              homeroomTeacherName: cls.homeroomTeacherName || '',
              isActive: cls.isActive,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (cls.homeroomTeacherUid) payload.homeroomTeacherUid = cls.homeroomTeacherUid;
            ops.push({ type: 'set', ref: doc(db, 'classes', cls.id), data: payload });
          }

          for (const oldClassId of displacedClassIds) {
            ops.push({
              type: 'update',
              ref: doc(db, 'classes', oldClassId),
              data: {
                homeroomTeacherId: '',
                homeroomTeacherName: '',
                homeroomTeacherUid: '',
                updatedAt: serverTimestamp(),
              },
            });
          }

          for (const [teacherId, classId] of teacherClassMap.entries()) {
            ops.push({
              type: 'update',
              ref: doc(db, 'teachers', teacherId),
              data: {
                homeroomClassId: classId,
                updatedAt: serverTimestamp(),
              },
            });
          }

          const CHUNK_SIZE = 400;
          for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
            const batch = writeBatch(db);
            for (const op of ops.slice(i, i + CHUNK_SIZE)) {
              if (op.type === 'set') {
                batch.set(op.ref, op.data);
              } else {
                batch.update(op.ref, op.data);
              }
            }
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'classes-bulk-import');
        }
      }

      await recordAuditLog(
        'IMPORT_KELAS_MASSAL',
        'Data Kelas',
        `Mengimpor ${validNew.length} data kelas & rombongan belajar dari Excel (${skipped} baris duplikat/tidak valid dilewati).`
      );
      return { added: validNew.length, skipped };
    },
    [
      academicYears,
      appMode,
      classes,
      currentUser,
      recordAuditLog,
      schoolSettings.activeAcademicYearId,
      teachers,
      updateSandboxStore,
      users,
    ]
  );

  // Violation Master CRUD
  const saveViolationMaster = useCallback(
    async (data: Partial<ViolationMaster>, isNew: boolean) => {
      if (!currentUser) return;
      const id = isNew ? makeId('vm') : String(data.id);
      const now = new Date().toISOString();
      const autoCode = getNextViolationCode(violationsMaster);
      const requestedCode = String(data.code || '').trim().toUpperCase();
      const codeExists =
        isNew &&
        requestedCode !== '' &&
        violationsMaster.some((v) => v.code.trim().toUpperCase() === requestedCode);
      const finalCode = isNew ? (!requestedCode || codeExists ? autoCode : requestedCode) : requestedCode || autoCode;

      const item: ViolationMaster = {
        id,
        code: finalCode,
        name: String(data.name || '').trim(),
        category: (data.category as ViolationMaster['category']) || 'Ringan',
        description: data.description?.trim() || '',
        points: Math.max(0, Math.round(Number(data.points) || 0)),
        severityLevel: data.severityLevel || data.category || 'Ringan',
        isActive: data.isActive ?? true,
        createdAt: isNew ? now : data.createdAt || now,
        updatedAt: now,
        updatedBy: currentUser.uid,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          violationsMaster: (isNew
            ? [...prev.violationsMaster, item]
            : prev.violationsMaster.map((v) => (v.id === id ? item : v))
          ).sort(compareViolationCodes),
        }));
      } else {
        try {
          const payload: Record<string, unknown> = {
            id: item.id,
            code: item.code,
            name: item.name,
            category: item.category,
            description: item.description || '',
            points: item.points,
            severityLevel: item.severityLevel || item.category,
            isActive: item.isActive,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          };
          if (isNew) {
            payload.createdAt = serverTimestamp();
            await setDoc(doc(db, 'violationsMaster', id), payload);
          } else {
            await updateDoc(doc(db, 'violationsMaster', id), payload);
          }
        } catch (err) {
          handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `violationsMaster/${id}`);
        }
      }
      await recordAuditLog(
        isNew ? 'TAMBAH_MASTER_PELANGGARAN' : 'UBAH_MASTER_PELANGGARAN',
        'Jenis Pelanggaran',
        `${isNew ? 'Menambahkan' : 'Memperbarui'} jenis pelanggaran ${item.code} (${item.name}, ${item.points} poin). Transaksi historis tetap menggunakan snapshot sebelumnya.`,
        id,
        item.name
      );
      notify('success', `Jenis pelanggaran ${item.code} — "${item.name}" berhasil disimpan.`);
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore, violationsMaster]
  );

  const bulkImportViolationsMaster = useCallback(
    async (
      rows: Array<Omit<ViolationMaster, 'id' | 'code' | 'createdAt' | 'updatedAt'> & { code?: string }>
    ) => {
      if (!currentUser) return { added: 0, skipped: 0 };
      const existingCodes = new Set(violationsMaster.map((v) => v.code.trim().toUpperCase()));
      const existingNames = new Set(violationsMaster.map((v) => v.name.trim().toLowerCase()));
      const validNew: ViolationMaster[] = [];
      let skipped = 0;
      const now = new Date().toISOString();

      for (const row of rows) {
        const cleanName = row.name.trim();
        if (!cleanName || existingNames.has(cleanName.toLowerCase())) {
          skipped += 1;
          continue;
        }
        const manualCode = String(row.code || '').trim().toUpperCase();
        const code =
          manualCode && !existingCodes.has(manualCode)
            ? manualCode
            : getNextViolationCode([...violationsMaster, ...validNew]);
        existingCodes.add(code);
        existingNames.add(cleanName.toLowerCase());
        validNew.push({
          ...row,
          id: makeId('vm'),
          code,
          name: cleanName,
          points: Math.max(0, Math.round(Number(row.points) || 0)),
          createdAt: now,
          updatedAt: now,
          updatedBy: currentUser.uid,
        });
      }

      if (validNew.length === 0) return { added: 0, skipped };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          violationsMaster: [...prev.violationsMaster, ...validNew].sort(compareViolationCodes),
        }));
      } else {
        try {
          const batch = writeBatch(db);
          for (const item of validNew) {
            batch.set(doc(db, 'violationsMaster', item.id), {
              ...item,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'violationsMaster-bulk');
        }
      }

      await recordAuditLog(
        'IMPORT_MASTER_PELANGGARAN',
        'Jenis Pelanggaran',
        `Mengimpor ${validNew.length} jenis pelanggaran dari Excel (${skipped} duplikat/kosong dilewati) dengan penomoran otomatis.`
      );
      return { added: validNew.length, skipped };
    },
    [appMode, currentUser, recordAuditLog, updateSandboxStore, violationsMaster]
  );

  // Violation Transaction with Immutable Snapshot & Summary Reconciliation
  const createViolationRecord = useCallback(
    async (payload: {
      incidentDate: string;
      studentId: string;
      violationId: string;
      chronology: string;
      location: string;
      evidenceUrl?: string;
      notes?: string;
    }) => {
      if (!currentUser) return;
      const student = students.find((s) => s.id === payload.studentId);
      const violation = violationsMaster.find((v) => v.id === payload.violationId);
      if (!student || !violation) {
        notify('error', 'Siswa atau jenis pelanggaran tidak ditemukan.');
        return;
      }

      const id = makeId('vr');
      const now = new Date().toISOString();

      const record: ViolationRecord = {
        id,
        incidentDate: payload.incidentDate,
        studentId: student.id,
        studentNis: student.nis,
        studentName: student.fullName,
        classId: student.currentClassId,
        className: student.currentClassName,
        homeroomTeacherUid: student.homeroomTeacherUid || '',
        academicYearId: schoolSettings.activeAcademicYearId,
        academicYearName: schoolSettings.activeAcademicYearName,
        semesterId: schoolSettings.activeSemesterId,
        semesterName: schoolSettings.activeSemesterName,
        violationId: violation.id,
        violationCode: violation.code,
        violationNameSnapshot: violation.name,
        categorySnapshot: violation.category,
        pointsSnapshot: violation.points,
        severitySnapshot: violation.severityLevel || violation.category,
        chronology: payload.chronology.trim(),
        location: payload.location.trim(),
        recorderUserId: currentUser.uid,
        recorderName: currentUser.displayName,
        evidenceUrl: payload.evidenceUrl || '',
        notes: payload.notes?.trim() || '',
        status: 'Tercatat',
        createdAt: now,
        updatedAt: now,
        updatedBy: currentUser.uid,
      };

      const prevPoints = pointsMap[student.id] || {
        semesterPoints: 0,
        yearPoints: 0,
        historicalPoints: 0,
        totalViolationsHistorical: 0,
      };
      const summaryId = `${student.id}_${schoolSettings.activeAcademicYearId}_${schoolSettings.activeSemesterId}`;
      const newSummary: StudentPointSummary = {
        id: summaryId,
        studentId: student.id,
        academicYearId: schoolSettings.activeAcademicYearId,
        semesterId: schoolSettings.activeSemesterId,
        classId: student.currentClassId,
        semesterPoints: prevPoints.semesterPoints + violation.points,
        yearPoints: prevPoints.yearPoints + violation.points,
        historicalPoints: prevPoints.historicalPoints + violation.points,
        violationCount: prevPoints.totalViolationsHistorical + 1,
        reconciledAt: now,
        updatedAt: now,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          violationRecords: [record, ...prev.violationRecords],
          pointSummaries: [
            newSummary,
            ...prev.pointSummaries.filter((p) => p.id !== summaryId),
          ],
        }));
      } else {
        try {
          const batch = writeBatch(db);
          const vrPayload: Record<string, unknown> = {
            id: record.id,
            incidentDate: record.incidentDate,
            studentId: record.studentId,
            studentNis: record.studentNis || '',
            studentName: record.studentName,
            classId: record.classId,
            className: record.className,
            academicYearId: record.academicYearId,
            academicYearName: record.academicYearName || '',
            semesterId: record.semesterId,
            semesterName: record.semesterName || '',
            violationId: record.violationId,
            violationCode: record.violationCode || '',
            violationNameSnapshot: record.violationNameSnapshot,
            categorySnapshot: record.categorySnapshot,
            pointsSnapshot: record.pointsSnapshot,
            severitySnapshot: record.severitySnapshot || '',
            chronology: record.chronology,
            location: record.location,
            recorderUserId: record.recorderUserId,
            recorderName: record.recorderName,
            evidenceUrl: record.evidenceUrl || '',
            notes: record.notes || '',
            status: record.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          };
          if (record.homeroomTeacherUid) vrPayload.homeroomTeacherUid = record.homeroomTeacherUid;
          batch.set(doc(db, 'violationRecords', id), vrPayload);
          batch.set(doc(db, 'studentPointSummaries', summaryId), {
            ...newSummary,
            reconciledAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `violationRecords/${id}`);
        }
      }

      await recordAuditLog(
        'CATAT_PELANGGARAN',
        'Transaksi Pelanggaran',
        `Mencatat pelanggaran "${violation.name}" (+${violation.points} poin) untuk ${student.fullName} (${student.currentClassName}).`,
        id,
        student.fullName
      );
      notify('success', `Pelanggaran untuk ${student.fullName} (+${violation.points} poin) berhasil dicatat.`);
    },
    [appMode, currentUser, notify, pointsMap, recordAuditLog, schoolSettings, students, updateSandboxStore, violationsMaster]
  );

  const createBulkViolationRecords = useCallback(
    async (payload: {
      incidentDate: string;
      studentIds: string[];
      violationId: string;
      chronology: string;
      location: string;
      evidenceUrl?: string;
      notes?: string;
    }): Promise<number> => {
      if (!currentUser) return 0;
      const uniqueIds = Array.from(new Set(payload.studentIds.filter(Boolean)));
      const targetStudents = uniqueIds
        .map((sid) => students.find((s) => s.id === sid))
        .filter((s): s is Student => Boolean(s));
      const violation = violationsMaster.find((v) => v.id === payload.violationId);

      if (targetStudents.length === 0 || !violation) {
        notify('error', 'Siswa atau jenis pelanggaran tidak valid.');
        return 0;
      }

      const now = new Date().toISOString();
      const baseBatchKey = makeId('vr');
      const cleanChronology = payload.chronology.trim().slice(0, 1000);
      const cleanLocation = payload.location.trim().slice(0, 150);
      const cleanEvidence = (payload.evidenceUrl || '').slice(0, 500);
      const cleanNotes = (payload.notes?.trim() || '').slice(0, 500);

      const records: ViolationRecord[] = [];
      const summaries: StudentPointSummary[] = [];

      targetStudents.forEach((student, idx) => {
        const id = targetStudents.length === 1 ? baseBatchKey : `${baseBatchKey}-${idx + 1}`;
        const record: ViolationRecord = {
          id,
          incidentDate: payload.incidentDate,
          studentId: student.id,
          studentNis: student.nis,
          studentName: student.fullName,
          classId: student.currentClassId,
          className: student.currentClassName,
          homeroomTeacherUid: student.homeroomTeacherUid || '',
          academicYearId: schoolSettings.activeAcademicYearId,
          academicYearName: schoolSettings.activeAcademicYearName,
          semesterId: schoolSettings.activeSemesterId,
          semesterName: schoolSettings.activeSemesterName,
          violationId: violation.id,
          violationCode: violation.code,
          violationNameSnapshot: violation.name,
          categorySnapshot: violation.category,
          pointsSnapshot: violation.points,
          severitySnapshot: violation.severityLevel || violation.category,
          chronology: cleanChronology,
          location: cleanLocation,
          recorderUserId: currentUser.uid,
          recorderName: currentUser.displayName,
          evidenceUrl: cleanEvidence,
          notes: cleanNotes,
          status: 'Tercatat',
          createdAt: now,
          updatedAt: now,
          updatedBy: currentUser.uid,
        };
        records.push(record);

        const prevPoints = pointsMap[student.id] || {
          semesterPoints: 0,
          yearPoints: 0,
          historicalPoints: 0,
          totalViolationsHistorical: 0,
        };
        const summaryId = `${student.id}_${schoolSettings.activeAcademicYearId}_${schoolSettings.activeSemesterId}`;
        summaries.push({
          id: summaryId,
          studentId: student.id,
          academicYearId: schoolSettings.activeAcademicYearId,
          semesterId: schoolSettings.activeSemesterId,
          classId: student.currentClassId,
          semesterPoints: prevPoints.semesterPoints + violation.points,
          yearPoints: prevPoints.yearPoints + violation.points,
          historicalPoints: prevPoints.historicalPoints + violation.points,
          violationCount: prevPoints.totalViolationsHistorical + 1,
          reconciledAt: now,
          updatedAt: now,
        });
      });

      if (appMode === 'sandbox') {
        const updatedSummaryIds = new Set(summaries.map((s) => s.id));
        updateSandboxStore((prev) => ({
          ...prev,
          violationRecords: [...records, ...prev.violationRecords],
          pointSummaries: [
            ...summaries,
            ...prev.pointSummaries.filter((p) => !updatedSummaryIds.has(p.id)),
          ],
        }));
      } else {
        const CHUNK_SIZE = 200; // 2 writes per student = max 400 ops per Firestore batch
        for (let i = 0; i < records.length; i += CHUNK_SIZE) {
          const chunkRecords = records.slice(i, i + CHUNK_SIZE);
          const chunkSummaries = summaries.slice(i, i + CHUNK_SIZE);
          try {
            const batch = writeBatch(db);
            chunkRecords.forEach((record, cIdx) => {
              const summary = chunkSummaries[cIdx];
              const vrPayload: Record<string, unknown> = {
                id: record.id,
                incidentDate: record.incidentDate,
                studentId: record.studentId,
                studentNis: record.studentNis || '',
                studentName: record.studentName.slice(0, 150),
                classId: record.classId,
                className: record.className.slice(0, 50),
                academicYearId: record.academicYearId,
                academicYearName: record.academicYearName || '',
                semesterId: record.semesterId,
                semesterName: record.semesterName || '',
                violationId: record.violationId,
                violationCode: record.violationCode || '',
                violationNameSnapshot: record.violationNameSnapshot.slice(0, 200),
                categorySnapshot: record.categorySnapshot,
                pointsSnapshot: record.pointsSnapshot,
                severitySnapshot: record.severitySnapshot || '',
                chronology: record.chronology,
                location: record.location,
                recorderUserId: record.recorderUserId,
                recorderName: record.recorderName.slice(0, 150),
                evidenceUrl: record.evidenceUrl || '',
                notes: record.notes || '',
                status: record.status,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                updatedBy: currentUser.uid,
              };
              if (record.homeroomTeacherUid) vrPayload.homeroomTeacherUid = record.homeroomTeacherUid;
              batch.set(doc(db, 'violationRecords', record.id), vrPayload);
              batch.set(doc(db, 'studentPointSummaries', summary.id), {
                ...summary,
                reconciledAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            });
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, 'violationRecords-bulk');
          }
        }
      }

      if (targetStudents.length === 1) {
        const st = targetStudents[0];
        await recordAuditLog(
          'CATAT_PELANGGARAN',
          'Transaksi Pelanggaran',
          `Mencatat pelanggaran "${violation.name}" (+${violation.points} poin) untuk ${st.fullName} (${st.currentClassName}).`,
          records[0].id,
          st.fullName
        );
        notify('success', `Pelanggaran untuk ${st.fullName} (+${violation.points} poin) berhasil dicatat.`);
      } else {
        const previewNames = targetStudents
          .slice(0, 5)
          .map((s) => `${s.fullName} (${s.currentClassName})`)
          .join(', ');
        const suffix = targetStudents.length > 5 ? `, dan ${targetStudents.length - 5} siswa lainnya` : '';
        await recordAuditLog(
          'CATAT_PELANGGARAN_MASSAL',
          'Transaksi Pelanggaran',
          `Mencatat pelanggaran "${violation.name}" (+${violation.points} poin) secara bersamaan untuk ${targetStudents.length} siswa: ${previewNames}${suffix}.`,
          records[0].id,
          `${targetStudents.length} siswa`
        );
        notify(
          'success',
          `Pelanggaran "${violation.name}" (+${violation.points} poin) berhasil dicatat untuk ${targetStudents.length} siswa.`
        );
      }

      return targetStudents.length;
    },
    [appMode, currentUser, notify, pointsMap, recordAuditLog, schoolSettings, students, updateSandboxStore, violationsMaster]
  );

  const updateViolationRecord = useCallback(
    async (
      record: ViolationRecord,
      updates: Partial<Pick<ViolationRecord, 'chronology' | 'location' | 'notes' | 'status' | 'incidentDate'>>
    ) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const updated: ViolationRecord = {
        ...record,
        ...updates,
        updatedAt: now,
        updatedBy: currentUser.uid,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          violationRecords: prev.violationRecords.map((r) => (r.id === record.id ? updated : r)),
        }));
      } else {
        try {
          await updateDoc(doc(db, 'violationRecords', record.id), {
            chronology: updated.chronology,
            location: updated.location,
            notes: updated.notes || '',
            status: updated.status,
            incidentDate: updated.incidentDate,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `violationRecords/${record.id}`);
        }
      }

      await recordAuditLog(
        'KOREKSI_PELANGGARAN',
        'Transaksi Pelanggaran',
        `Memperbarui catatan pelanggaran ${record.studentName} (${record.violationNameSnapshot}) dengan status: ${updated.status}.`,
        record.id,
        record.studentName
      );
      notify('success', 'Catatan pelanggaran berhasil diperbarui.');
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  // Coaching Records CRUD
  const createCoachingRecord = useCallback(
    async (payload: {
      coachingDate: string;
      studentId: string;
      coachingType: CoachingRecord['coachingType'];
      notes: string;
      followUp: string;
      completionStatus: CoachingRecord['completionStatus'];
    }) => {
      if (!currentUser) return;
      const student = students.find((s) => s.id === payload.studentId);
      if (!student) {
        notify('error', 'Siswa tidak ditemukan.');
        return;
      }

      const id = makeId('cr');
      const now = new Date().toISOString();
      const currentEffective = pointsMap[student.id]?.effectivePoints ?? 0;

      const record: CoachingRecord = {
        id,
        coachingDate: payload.coachingDate,
        studentId: student.id,
        studentNis: student.nis,
        studentName: student.fullName,
        classId: student.currentClassId,
        className: student.currentClassName,
        homeroomTeacherUid: student.homeroomTeacherUid || '',
        academicYearId: schoolSettings.activeAcademicYearId,
        semesterId: schoolSettings.activeSemesterId,
        pointsAtCoaching: currentEffective,
        coachingType: payload.coachingType,
        coachUserId: currentUser.uid,
        coachName: currentUser.displayName,
        notes: payload.notes.trim(),
        followUp: payload.followUp.trim(),
        completionStatus: payload.completionStatus,
        createdAt: now,
        updatedAt: now,
        updatedBy: currentUser.uid,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          coachingRecords: [record, ...prev.coachingRecords],
        }));
      } else {
        try {
          const fbPayload: Record<string, unknown> = {
            id: record.id,
            coachingDate: record.coachingDate,
            studentId: record.studentId,
            studentNis: record.studentNis || '',
            studentName: record.studentName,
            classId: record.classId || '',
            className: record.className || '',
            academicYearId: record.academicYearId || '',
            semesterId: record.semesterId || '',
            pointsAtCoaching: record.pointsAtCoaching,
            coachingType: record.coachingType,
            coachUserId: record.coachUserId,
            coachName: record.coachName,
            notes: record.notes || '',
            followUp: record.followUp || '',
            completionStatus: record.completionStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          };
          if (record.homeroomTeacherUid) fbPayload.homeroomTeacherUid = record.homeroomTeacherUid;
          await setDoc(doc(db, 'coachingRecords', id), fbPayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `coachingRecords/${id}`);
        }
      }

      await recordAuditLog(
        'CATAT_PEMBINAAN',
        'Pembinaan Siswa',
        `Mencatat pembinaan "${payload.coachingType}" untuk ${student.fullName} (poin saat pembinaan: ${currentEffective}).`,
        id,
        student.fullName
      );
      notify('success', `Catatan pembinaan untuk ${student.fullName} berhasil disimpan.`);
    },
    [appMode, currentUser, notify, pointsMap, recordAuditLog, schoolSettings, students, updateSandboxStore]
  );

  const updateCoachingRecord = useCallback(
    async (
      record: CoachingRecord,
      updates: Partial<Pick<CoachingRecord, 'notes' | 'followUp' | 'completionStatus' | 'coachingType'>>
    ) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const updated: CoachingRecord = {
        ...record,
        ...updates,
        updatedAt: now,
        updatedBy: currentUser.uid,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          coachingRecords: prev.coachingRecords.map((c) => (c.id === record.id ? updated : c)),
        }));
      } else {
        try {
          await updateDoc(doc(db, 'coachingRecords', record.id), {
            notes: updated.notes || '',
            followUp: updated.followUp || '',
            completionStatus: updated.completionStatus,
            coachingType: updated.coachingType,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `coachingRecords/${record.id}`);
        }
      }
      await recordAuditLog(
        'UBAH_PEMBINAAN',
        'Pembinaan Siswa',
        `Memperbarui tindak lanjut pembinaan ${record.studentName} menjadi status ${updated.completionStatus}.`,
        record.id,
        record.studentName
      );
      notify('success', 'Data pembinaan berhasil diperbarui.');
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  // Academic Year & Semester Management
  const saveAcademicYear = useCallback(
    async (data: Partial<AcademicYear>, isNew: boolean) => {
      if (!currentUser) return;
      const id = isNew ? makeId('ay') : String(data.id);
      const now = new Date().toISOString();
      const year: AcademicYear = {
        id,
        name: String(data.name || '').trim(),
        startDate: String(data.startDate || ''),
        endDate: String(data.endDate || ''),
        status: data.status || 'Mendatang',
        isActive: data.isActive ?? false,
        createdAt: isNew ? now : data.createdAt || now,
        updatedAt: now,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          academicYears: isNew
            ? [year, ...prev.academicYears]
            : prev.academicYears.map((y) => (y.id === id ? year : y)),
        }));
      } else {
        try {
          const payload: Record<string, unknown> = {
            ...year,
            updatedAt: serverTimestamp(),
          };
          if (isNew) payload.createdAt = serverTimestamp();
          await setDoc(doc(db, 'academicYears', id), payload, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `academicYears/${id}`);
        }
      }
      await recordAuditLog(
        isNew ? 'TAMBAH_TAHUN_PELAJARAN' : 'UBAH_TAHUN_PELAJARAN',
        'Tahun Pelajaran',
        `${isNew ? 'Menambahkan' : 'Memperbarui'} tahun pelajaran ${year.name}.`,
        id,
        year.name
      );
      notify('success', `Tahun pelajaran ${year.name} berhasil disimpan.`);
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  const activateAcademicYear = useCallback(
    async (year: AcademicYear) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => {
          const nextYears = prev.academicYears.map((y) => ({
            ...y,
            isActive: y.id === year.id,
            status: (y.id === year.id ? 'Aktif' : y.status === 'Aktif' ? 'Arsip' : y.status) as AcademicYear['status'],
            updatedAt: now,
          }));
          return {
            ...prev,
            academicYears: nextYears,
            schoolSettings: {
              ...prev.schoolSettings,
              activeAcademicYearId: year.id,
              activeAcademicYearName: year.name,
              updatedAt: now,
              updatedBy: currentUser.uid,
            },
          };
        });
      } else {
        try {
          const batch = writeBatch(db);
          for (const y of academicYears) {
            const nextActive = y.id === year.id;
            const nextStatus = nextActive ? 'Aktif' : y.status === 'Aktif' ? 'Arsip' : y.status;
            batch.update(doc(db, 'academicYears', y.id), {
              isActive: nextActive,
              status: nextStatus,
              updatedAt: serverTimestamp(),
            });
          }
          batch.update(doc(db, 'schoolSettings', 'main'), {
            activeAcademicYearId: year.id,
            activeAcademicYearName: year.name,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `academicYears/${year.id}`);
        }
      }
      await recordAuditLog(
        'AKTIFKAN_TAHUN_PELAJARAN',
        'Tahun Pelajaran',
        `Mengaktifkan Tahun Pelajaran ${year.name} (data historis & kelas siswa tetap terjaga; kenaikan kelas diproses terpisah).`,
        year.id,
        year.name
      );
      notify('success', `Tahun pelajaran ${year.name} kini aktif.`);
    },
    [academicYears, appMode, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  const archiveAcademicYear = useCallback(
    async (year: AcademicYear) => {
      if (!currentUser || year.isActive) return;
      const now = new Date().toISOString();
      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          academicYears: prev.academicYears.map((y) =>
            y.id === year.id ? { ...y, status: 'Arsip', isActive: false, updatedAt: now } : y
          ),
        }));
      } else {
        try {
          await updateDoc(doc(db, 'academicYears', year.id), {
            status: 'Arsip',
            isActive: false,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `academicYears/${year.id}`);
        }
      }
      await recordAuditLog(
        'ARSIP_TAHUN_PELAJARAN',
        'Tahun Pelajaran',
        `Mengarsipkan tahun pelajaran ${year.name}.`,
        year.id,
        year.name
      );
      notify('success', `Tahun pelajaran ${year.name} diarsipkan.`);
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  const saveSemester = useCallback(
    async (data: Partial<Semester>, isNew: boolean) => {
      if (!currentUser) return;
      const id = isNew ? makeId('sem') : String(data.id);
      const ay = academicYears.find((y) => y.id === data.academicYearId);
      const now = new Date().toISOString();
      const sem: Semester = {
        id,
        academicYearId: ay?.id || String(data.academicYearId || schoolSettings.activeAcademicYearId),
        academicYearName: ay?.name || data.academicYearName || schoolSettings.activeAcademicYearName,
        name: (data.name as Semester['name']) || 'Ganjil',
        startDate: String(data.startDate || ''),
        endDate: String(data.endDate || ''),
        isActive: data.isActive ?? false,
        createdAt: isNew ? now : data.createdAt || now,
        updatedAt: now,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          semesters: isNew
            ? [sem, ...prev.semesters]
            : prev.semesters.map((s) => (s.id === id ? sem : s)),
        }));
      } else {
        try {
          const payload: Record<string, unknown> = {
            ...sem,
            updatedAt: serverTimestamp(),
          };
          if (isNew) payload.createdAt = serverTimestamp();
          await setDoc(doc(db, 'semesters', id), payload, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `semesters/${id}`);
        }
      }
      await recordAuditLog(
        isNew ? 'TAMBAH_SEMESTER' : 'UBAH_SEMESTER',
        'Semester',
        `${isNew ? 'Menambahkan' : 'Memperbarui'} Semester ${sem.name} (${sem.academicYearName}).`,
        id,
        `${sem.name} ${sem.academicYearName}`
      );
      notify('success', `Semester ${sem.name} (${sem.academicYearName}) berhasil disimpan.`);
    },
    [academicYears, appMode, currentUser, notify, recordAuditLog, schoolSettings.activeAcademicYearId, schoolSettings.activeAcademicYearName, updateSandboxStore]
  );

  const activateSemester = useCallback(
    async (sem: Semester) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          semesters: prev.semesters.map((s) => ({
            ...s,
            isActive: s.id === sem.id,
            updatedAt: now,
          })),
          schoolSettings: {
            ...prev.schoolSettings,
            activeSemesterId: sem.id,
            activeSemesterName: sem.name,
            updatedAt: now,
            updatedBy: currentUser.uid,
          },
        }));
      } else {
        try {
          const batch = writeBatch(db);
          for (const s of semesters) {
            batch.update(doc(db, 'semesters', s.id), {
              isActive: s.id === sem.id,
              updatedAt: serverTimestamp(),
            });
          }
          batch.update(doc(db, 'schoolSettings', 'main'), {
            activeSemesterId: sem.id,
            activeSemesterName: sem.name,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `semesters/${sem.id}`);
        }
      }
      await recordAuditLog(
        'AKTIFKAN_SEMESTER',
        'Semester',
        `Mengaktifkan Semester ${sem.name} (${sem.academicYearName || ''}).`,
        sem.id,
        sem.name
      );
      notify('success', `Semester ${sem.name} berhasil diaktifkan.`);
    },
    [appMode, currentUser, notify, recordAuditLog, semesters, updateSandboxStore]
  );

  // School Settings, Policy & Thresholds
  const saveSchoolSettings = useCallback(
    async (updates: Partial<SchoolSetting>) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const next: SchoolSetting = {
        ...schoolSettings,
        ...updates,
        id: 'main',
        updatedAt: now,
        updatedBy: currentUser.uid,
      };
      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({ ...prev, schoolSettings: next }));
      } else {
        try {
          await setDoc(
            doc(db, 'schoolSettings', 'main'),
            { ...next, updatedAt: serverTimestamp(), updatedBy: currentUser.uid },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, 'schoolSettings/main');
        }
      }
      await recordAuditLog(
        'UBAH_IDENTITAS_SEKOLAH',
        'Pengaturan Sekolah',
        `Memperbarui identitas & konfigurasi sekolah (${next.schoolName}).`,
        'main',
        next.schoolName
      );
      notify('success', 'Pengaturan identitas sekolah berhasil disimpan.');
    },
    [appMode, currentUser, notify, recordAuditLog, schoolSettings, updateSandboxStore]
  );

  const updateAccumulationPolicy = useCallback(
    async (policy: AccumulationPolicy) => {
      await saveSchoolSettings({ accumulationPolicy: policy });
    },
    [saveSchoolSettings]
  );

  const updatePointThresholds = useCallback(
    async (thresholds: PointThreshold[]) => {
      await saveSchoolSettings({ pointThresholds: thresholds });
    },
    [saveSchoolSettings]
  );

  // Mass & Manual Promotion + Undo
  const executeMassPromotion = useCallback(
    async (payload: {
      sourceAcademicYearId: string;
      targetAcademicYearId: string;
      mappings: { sourceClassId: string; targetClassId: string; studentIds: string[] }[];
      notes?: string;
    }) => {
      if (!currentUser) return;
      const targetYear = academicYears.find((y) => y.id === payload.targetAcademicYearId);
      const allStudentIds = payload.mappings.flatMap((m) => m.studentIds);
      const uniqueIds = new Set(allStudentIds);

      if (uniqueIds.size !== allStudentIds.length) {
        notify('error', 'Validasi gagal: terdapat siswa yang dipilih ganda dalam satu proses.');
        return;
      }
      if (allStudentIds.length === 0) {
        notify('error', 'Pilih minimal satu siswa untuk diproses kenaikan kelas.');
        return;
      }

      // Prevent already processed students in the same target academic year
      const alreadyPromoted = new Set(
        classHistories
          .filter(
            (ch) =>
              ch.academicYearId === payload.targetAcademicYearId &&
              ch.status !== 'Dibatalkan'
          )
          .map((ch) => ch.studentId)
      );
      const duplicates = allStudentIds.filter((id) => alreadyPromoted.has(id));
      if (duplicates.length > 0) {
        notify(
          'error',
          `${duplicates.length} siswa sudah tercatat pada tahun pelajaran tujuan. Hapus centang atau batalkan transaksi sebelumnya.`
        );
        return;
      }

      const txId = makeId('promo');
      const now = new Date().toISOString();

      const txRecord: PromotionTransaction = {
        id: txId,
        type: 'Massal',
        sourceAcademicYearId: payload.sourceAcademicYearId,
        targetAcademicYearId: payload.targetAcademicYearId,
        sourceClassId: payload.mappings[0]?.sourceClassId || '',
        targetClassId: payload.mappings[0]?.targetClassId || '',
        studentIds: allStudentIds,
        itemCount: allStudentIds.length,
        status: 'Selesai',
        notes: payload.notes || `Kenaikan kelas massal (${payload.mappings.length} rombel)`,
        executedBy: currentUser.uid,
        executedByName: currentUser.displayName,
        createdAt: now,
        updatedAt: now,
      };

      const newHistories: StudentClassHistory[] = [];
      const studentUpdates: { id: string; classId: string; className: string; homeroomTeacherUid: string }[] = [];

      for (const map of payload.mappings) {
        const srcClass = classes.find((c) => c.id === map.sourceClassId);
        const dstClass = classes.find((c) => c.id === map.targetClassId);
        if (!srcClass || !dstClass || srcClass.id === dstClass.id) {
          notify('error', 'Pemetaan kelas asal dan kelas tujuan tidak valid.');
          return;
        }
        for (const sid of map.studentIds) {
          const stu = students.find((s) => s.id === sid);
          if (!stu) continue;
          studentUpdates.push({
            id: stu.id,
            classId: dstClass.id,
            className: dstClass.name,
            homeroomTeacherUid: dstClass.homeroomTeacherUid || '',
          });
          newHistories.push({
            id: makeId('ch'),
            studentId: stu.id,
            studentNis: stu.nis,
            studentName: stu.fullName,
            academicYearId: payload.targetAcademicYearId,
            academicYearName: targetYear?.name || '',
            classId: dstClass.id,
            className: dstClass.name,
            gradeLevel: dstClass.gradeLevel,
            status: 'Naik Kelas',
            promotionTransactionId: txId,
            createdAt: now,
            createdBy: currentUser.uid,
          });
        }
      }

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          students: prev.students.map((s) => {
            const upd = studentUpdates.find((u) => u.id === s.id);
            return upd
              ? {
                  ...s,
                  currentClassId: upd.classId,
                  currentClassName: upd.className,
                  homeroomTeacherUid: upd.homeroomTeacherUid,
                  updatedAt: now,
                  updatedBy: currentUser.uid,
                }
              : s;
          }),
          classHistories: [...newHistories, ...prev.classHistories],
          promotionTransactions: [txRecord, ...prev.promotionTransactions],
        }));
      } else {
        try {
          const batch = writeBatch(db);
          for (const upd of studentUpdates) {
            const sUpdate: Record<string, unknown> = {
              currentClassId: upd.classId,
              currentClassName: upd.className,
              updatedAt: serverTimestamp(),
              updatedBy: currentUser.uid,
            };
            if (upd.homeroomTeacherUid) sUpdate.homeroomTeacherUid = upd.homeroomTeacherUid;
            batch.update(doc(db, 'students', upd.id), sUpdate);
          }
          for (const ch of newHistories) {
            batch.set(doc(db, 'studentClassHistory', ch.id), {
              ...ch,
              createdAt: serverTimestamp(),
            });
          }
          batch.set(doc(db, 'promotionTransactions', txId), {
            ...txRecord,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'promotionTransactions-mass');
        }
      }

      await recordAuditLog(
        'KENAIKAN_KELAS_MASSAL',
        'Kenaikan Kelas',
        `Memproses kenaikan kelas massal untuk ${allStudentIds.length} siswa menuju tahun pelajaran ${targetYear?.name || payload.targetAcademicYearId}.`,
        txId,
        `${allStudentIds.length} Siswa`
      );
      notify('success', `Kenaikan kelas massal untuk ${allStudentIds.length} siswa berhasil diproses.`);
    },
    [academicYears, appMode, classHistories, classes, currentUser, notify, recordAuditLog, students, updateSandboxStore]
  );

  const executeManualPromotion = useCallback(
    async (payload: {
      sourceAcademicYearId: string;
      targetAcademicYearId: string;
      studentId: string;
      actionStatus: 'Naik Kelas' | 'Tinggal Kelas' | 'Pindah Sekolah' | 'Lulus';
      targetClassId?: string;
      notes?: string;
    }) => {
      if (!currentUser) return;
      const stu = students.find((s) => s.id === payload.studentId);
      const targetYear = academicYears.find((y) => y.id === payload.targetAcademicYearId);
      if (!stu) return;

      const dstClass = payload.targetClassId
        ? classes.find((c) => c.id === payload.targetClassId)
        : undefined;

      if ((payload.actionStatus === 'Naik Kelas' || payload.actionStatus === 'Tinggal Kelas') && !dstClass) {
        notify('error', 'Harap pilih kelas tujuan untuk status Naik Kelas / Tinggal Kelas.');
        return;
      }

      const txId = makeId('promo');
      const now = new Date().toISOString();
      const newStatus: Student['status'] =
        payload.actionStatus === 'Lulus'
          ? 'Lulus'
          : payload.actionStatus === 'Pindah Sekolah'
          ? 'Pindah'
          : 'Aktif';

      const nextClassId = dstClass ? dstClass.id : stu.currentClassId;
      const nextClassName =
        payload.actionStatus === 'Lulus'
          ? 'Lulus'
          : payload.actionStatus === 'Pindah Sekolah'
          ? 'Pindah'
          : dstClass?.name || stu.currentClassName;

      const ch: StudentClassHistory = {
        id: makeId('ch'),
        studentId: stu.id,
        studentNis: stu.nis,
        studentName: stu.fullName,
        academicYearId: payload.targetAcademicYearId,
        academicYearName: targetYear?.name || '',
        classId: nextClassId,
        className: nextClassName,
        gradeLevel:
          payload.actionStatus === 'Lulus'
            ? 'Lulus'
            : payload.actionStatus === 'Pindah Sekolah'
            ? 'Pindah'
            : dstClass?.gradeLevel || 'X',
        status: payload.actionStatus,
        promotionTransactionId: txId,
        createdAt: now,
        createdBy: currentUser.uid,
      };

      const txRecord: PromotionTransaction = {
        id: txId,
        type: 'Manual',
        sourceAcademicYearId: payload.sourceAcademicYearId,
        targetAcademicYearId: payload.targetAcademicYearId,
        sourceClassId: stu.currentClassId,
        targetClassId: nextClassId,
        studentIds: [stu.id],
        itemCount: 1,
        status: 'Selesai',
        notes: payload.notes || `${payload.actionStatus}: ${stu.fullName} -> ${nextClassName}`,
        executedBy: currentUser.uid,
        executedByName: currentUser.displayName,
        createdAt: now,
        updatedAt: now,
      };

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          students: prev.students.map((s) =>
            s.id === stu.id
              ? {
                  ...s,
                  currentClassId: nextClassId,
                  currentClassName: nextClassName,
                  homeroomTeacherUid: dstClass?.homeroomTeacherUid ?? s.homeroomTeacherUid,
                  status: newStatus,
                  updatedAt: now,
                  updatedBy: currentUser.uid,
                }
              : s
          ),
          classHistories: [ch, ...prev.classHistories],
          promotionTransactions: [txRecord, ...prev.promotionTransactions],
        }));
      } else {
        try {
          const batch = writeBatch(db);
          const sUpdate: Record<string, unknown> = {
            currentClassId: nextClassId,
            currentClassName: nextClassName,
            status: newStatus,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          };
          if (dstClass?.homeroomTeacherUid) {
            sUpdate.homeroomTeacherUid = dstClass.homeroomTeacherUid;
          }
          batch.update(doc(db, 'students', stu.id), sUpdate);
          batch.set(doc(db, 'studentClassHistory', ch.id), {
            ...ch,
            createdAt: serverTimestamp(),
          });
          batch.set(doc(db, 'promotionTransactions', txId), {
            ...txRecord,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `promotionTransactions/${txId}`);
        }
      }

      await recordAuditLog(
        'KENAIKAN_KELAS_MANUAL',
        'Kenaikan Kelas',
        `Memproses ${payload.actionStatus} untuk ${stu.fullName} ke ${nextClassName}.`,
        txId,
        stu.fullName
      );
      notify('success', `Status ${stu.fullName} (${payload.actionStatus}) berhasil diproses.`);
    },
    [academicYears, appMode, classes, currentUser, notify, recordAuditLog, students, updateSandboxStore]
  );

  const revertPromotionTransaction = useCallback(
    async (tx: PromotionTransaction) => {
      if (!currentUser || tx.status === 'Dibatalkan') return;
      const now = new Date().toISOString();
      const targetStudentIds = new Set(tx.studentIds || []);

      // Find previous class for each affected student from classHistories before this tx
      const restoreMap: Record<string, { classId: string; className: string }> = {};
      for (const sid of targetStudentIds) {
        const previous = classHistories
          .filter(
            (ch) =>
              ch.studentId === sid &&
              ch.promotionTransactionId !== tx.id &&
              ch.status !== 'Dibatalkan'
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

        if (previous) {
          restoreMap[sid] = { classId: previous.classId, className: previous.className };
        } else if (tx.sourceClassId) {
          const srcCls = classes.find((c) => c.id === tx.sourceClassId);
          if (srcCls) restoreMap[sid] = { classId: srcCls.id, className: srcCls.name };
        }
      }

      const affectedHistories = classHistories.filter(
        (ch) => ch.promotionTransactionId === tx.id
      );

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          students: prev.students.map((s) => {
            const rst = restoreMap[s.id];
            if (!targetStudentIds.has(s.id) || !rst) return s;
            return {
              ...s,
              currentClassId: rst.classId,
              currentClassName: rst.className,
              status: 'Aktif',
              updatedAt: now,
              updatedBy: currentUser.uid,
            };
          }),
          classHistories: prev.classHistories.map((ch) =>
            ch.promotionTransactionId === tx.id ? { ...ch, status: 'Dibatalkan' } : ch
          ),
          promotionTransactions: prev.promotionTransactions.map((p) =>
            p.id === tx.id
              ? { ...p, status: 'Dibatalkan', notes: `${p.notes || ''} [Dibatalkan]`, updatedAt: now }
              : p
          ),
        }));
      } else {
        try {
          const batch = writeBatch(db);
          for (const sid of targetStudentIds) {
            const rst = restoreMap[sid];
            if (rst) {
              batch.update(doc(db, 'students', sid), {
                currentClassId: rst.classId,
                currentClassName: rst.className,
                status: 'Aktif',
                updatedAt: serverTimestamp(),
                updatedBy: currentUser.uid,
              });
            }
          }
          for (const ch of affectedHistories) {
            batch.update(doc(db, 'studentClassHistory', ch.id), {
              status: 'Dibatalkan',
            });
          }
          batch.update(doc(db, 'promotionTransactions', tx.id), {
            status: 'Dibatalkan',
            notes: `${tx.notes || ''} [Dibatalkan oleh ${currentUser.displayName}]`.slice(0, 500),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `promotionTransactions/${tx.id}`);
        }
      }

      await recordAuditLog(
        'BATALKAN_KENAIKAN_KELAS',
        'Kenaikan Kelas',
        `Membatalkan dan memulihkan transaksi kenaikan kelas (${tx.itemCount} siswa).`,
        tx.id,
        `${tx.itemCount} Siswa`
      );
      notify('success', 'Transaksi kenaikan kelas berhasil dibatalkan dan data kelas dipulihkan.');
    },
    [appMode, classHistories, classes, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  // User / Invite Management
  const saveUserOrInvite = useCallback(
    async (payload: {
      email?: string;
      displayName: string;
      role: UserRole;
      teacherId?: string;
      assignedClassIds?: string[];
      isActive: boolean;
      existingUid?: string;
      existingInviteId?: string;
    }) => {
      if (!currentUser) return;
      const email = (payload.email || '').trim().toLowerCase();
      const displayName = payload.displayName.trim();
      const now = new Date().toISOString();

      if (appMode === 'sandbox') {
        const uid = payload.existingUid || makeId('user');
        const existingUser = users.find((u) => u.uid === uid);
        const userObj: UserAccount = {
          uid,
          email: email || existingUser?.email || '',
          displayName,
          role: payload.role,
          teacherId: payload.teacherId || '',
          assignedClassIds: payload.assignedClassIds || [],
          ...(existingUser?.dashboardPreferences
            ? { dashboardPreferences: existingUser.dashboardPreferences }
            : {}),
          isActive: payload.isActive,
          createdAt: existingUser?.createdAt || now,
          updatedAt: now,
        };
        updateSandboxStore((prev) => ({
          ...prev,
          users: payload.existingUid
            ? prev.users.map((u) => (u.uid === uid ? userObj : u))
            : [userObj, ...prev.users],
        }));
      } else {
        try {
          if (payload.existingUid) {
            await updateDoc(doc(db, 'users', payload.existingUid), {
              displayName,
              role: payload.role,
              teacherId: payload.teacherId || '',
              assignedClassIds: payload.assignedClassIds || [],
              isActive: payload.isActive,
              updatedAt: serverTimestamp(),
            });
          } else if (payload.existingInviteId) {
            const inviteUpdate: Record<string, unknown> = {
              displayName,
              role: payload.role,
              teacherId: payload.teacherId || '',
              assignedClassIds: payload.assignedClassIds || [],
              isActive: payload.isActive,
              updatedAt: serverTimestamp(),
            };
            if (email && email.length >= 3) {
              inviteUpdate.email = email;
            }
            await updateDoc(doc(db, 'userInvites', payload.existingInviteId), inviteUpdate);
          } else {
            const inviteId = makeId('inv');
            const inviteCreate: Record<string, unknown> = {
              id: inviteId,
              displayName,
              role: payload.role,
              teacherId: payload.teacherId || '',
              assignedClassIds: payload.assignedClassIds || [],
              isActive: payload.isActive,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (email && email.length >= 3) {
              inviteCreate.email = email;
            }
            await setDoc(doc(db, 'userInvites', inviteId), inviteCreate);
          }
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            payload.existingUid ? `users/${payload.existingUid}` : 'userInvites'
          );
        }
      }

      const targetLabel = email || displayName;
      await recordAuditLog(
        'KELOLA_HAK_AKSES_PENGGUNA',
        'Pengaturan Pengguna',
        `Mengatur akun ${targetLabel} dengan peran ${ROLE_LABELS[payload.role]} (status: ${payload.isActive ? 'Aktif' : 'Nonaktif'}).`,
        payload.existingUid || payload.existingInviteId,
        targetLabel
      );
      notify('success', `Hak akses pengguna ${displayName} berhasil disimpan.`);
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore, users]
  );

  const removeAdminAccess = useCallback(
    async (target: { uid?: string; inviteId?: string; displayName: string }) => {
      if (!currentUser) return;
      const now = new Date().toISOString();

      if (appMode === 'sandbox') {
        if (target.uid) {
          updateSandboxStore((prev) => ({
            ...prev,
            users: prev.users
              .map((u) => {
                if (u.uid !== target.uid) return u;
                if (!u.email) return null;
                return { ...u, role: 'guru' as UserRole, updatedAt: now };
              })
              .filter((u): u is UserAccount => u !== null),
          }));
        }
      } else {
        try {
          if (target.inviteId) {
            await deleteDoc(doc(db, 'userInvites', target.inviteId));
          } else if (target.uid) {
            await updateDoc(doc(db, 'users', target.uid), {
              role: 'guru',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(
            err,
            target.inviteId ? OperationType.DELETE : OperationType.UPDATE,
            target.inviteId ? `userInvites/${target.inviteId}` : `users/${target.uid}`
          );
        }
      }

      await recordAuditLog(
        'CABUT_HAK_AKSES_ADMIN',
        'Pengaturan Pengguna',
        `Mencabut hak akses Admin Kesiswaan dari ${target.displayName}.`,
        target.uid || target.inviteId,
        target.displayName
      );
      notify('success', `Hak akses Admin Kesiswaan untuk ${target.displayName} berhasil dicabut.`);
    },
    [appMode, currentUser, notify, recordAuditLog, updateSandboxStore]
  );

  const saveDashboardPreferences = useCallback(
    async (prefs: DashboardWidgetPreferences) => {
      if (!currentUser) return;
      const sanitized = (Object.keys(DEFAULT_DASHBOARD_PREFERENCES) as DashboardWidgetId[]).reduce(
        (acc, key) => {
          acc[key] = typeof prefs[key] === 'boolean' ? prefs[key] : DEFAULT_DASHBOARD_PREFERENCES[key];
          return acc;
        },
        {} as DashboardWidgetPreferences
      );
      const now = new Date().toISOString();

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.uid === currentUser.uid ? { ...u, dashboardPreferences: sanitized, updatedAt: now } : u
          ),
        }));
        setCurrentUser((prev) =>
          prev ? { ...prev, dashboardPreferences: sanitized, updatedAt: now } : prev
        );
      } else {
        try {
          await updateDoc(doc(db, 'users', currentUser.uid), {
            dashboardPreferences: sanitized,
            updatedAt: serverTimestamp(),
          });
          setCurrentUser((prev) =>
            prev ? { ...prev, dashboardPreferences: sanitized, updatedAt: now } : prev
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
          return;
        }
      }
      notify('success', 'Preferensi tampilan dashboard berhasil disimpan ke profil Anda.');
    },
    [appMode, currentUser, notify, updateSandboxStore]
  );

  // Reconcile Point Summaries from source violationRecords
  const reconcileAllPointSummaries = useCallback(async () => {
    if (!currentUser) return;
    const now = new Date().toISOString();
    const summaries: StudentPointSummary[] = students.map((s) => {
      const p = pointsMap[s.id];
      return {
        id: `${s.id}_${schoolSettings.activeAcademicYearId}_${schoolSettings.activeSemesterId}`,
        studentId: s.id,
        academicYearId: schoolSettings.activeAcademicYearId,
        semesterId: schoolSettings.activeSemesterId,
        classId: s.currentClassId,
        semesterPoints: p?.semesterPoints ?? 0,
        yearPoints: p?.yearPoints ?? 0,
        historicalPoints: p?.historicalPoints ?? 0,
        violationCount: p?.totalViolationsHistorical ?? 0,
        reconciledAt: now,
        updatedAt: now,
      };
    });

    if (appMode === 'sandbox') {
      updateSandboxStore((prev) => ({
        ...prev,
        pointSummaries: summaries,
      }));
    } else {
      try {
        const batch = writeBatch(db);
        for (const sum of summaries) {
          batch.set(doc(db, 'studentPointSummaries', sum.id), {
            ...sum,
            reconciledAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'studentPointSummaries-reconcile');
      }
    }
    await recordAuditLog(
      'REKONSILIASI_POIN',
      'Rekapitulasi',
      `Menghitung ulang dan menyinkronkan ringkasan poin ${summaries.length} siswa terhadap transaksi pelanggaran asli.`
    );
    notify('success', `Rekonsiliasi poin untuk ${summaries.length} siswa selesai.`);
  }, [appMode, currentUser, notify, pointsMap, recordAuditLog, schoolSettings, students, updateSandboxStore]);

  const purgeSchoolData = useCallback(
    async (targets: { students: boolean; teachers: boolean; violations: boolean }) => {
      if (!currentUser || currentUser.role !== 'super_admin') {
        notify('error', 'Hanya Super Admin yang dapat menghapus data master secara massal.');
        return;
      }
      if (!targets.students && !targets.teachers && !targets.violations) {
        notify('error', 'Pilih minimal satu kategori data yang akan dihapus.');
        return;
      }

      const deletedParts: string[] = [];
      if (targets.students) deletedParts.push(`Data Siswa (${students.length})`);
      if (targets.teachers) deletedParts.push(`Data Guru (${teachers.length})`);
      if (targets.violations) {
        deletedParts.push(
          `Data Pelanggaran (${violationRecords.length} catatan & ${violationsMaster.length} jenis)`
        );
      }

      if (appMode === 'sandbox') {
        updateSandboxStore((prev) => ({
          ...prev,
          students: targets.students ? [] : prev.students,
          classHistories: targets.students ? [] : prev.classHistories,
          coachingRecords: targets.students ? [] : prev.coachingRecords,
          teachers: targets.teachers ? [] : prev.teachers,
          classes: targets.teachers
            ? prev.classes.map((c) => ({
                ...c,
                homeroomTeacherId: '',
                homeroomTeacherName: '',
                homeroomTeacherUid: '',
              }))
            : prev.classes,
          violationsMaster: targets.violations ? [] : prev.violationsMaster,
          violationRecords:
            targets.violations || targets.students ? [] : prev.violationRecords,
          pointSummaries:
            targets.violations || targets.students ? [] : prev.pointSummaries,
        }));
      } else {
        try {
          type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
          const ops: BatchOp[] = [];
          const seenDeletes = new Set<string>();
          const queueDelete = (colName: string, id: string) => {
            const key = `${colName}/${id}`;
            if (seenDeletes.has(key)) return;
            seenDeletes.add(key);
            ops.push((batch) => batch.delete(doc(db, colName, id)));
          };

          if (targets.students) {
            students.forEach((s) => queueDelete('students', s.id));
            classHistories.forEach((ch) => queueDelete('studentClassHistory', ch.id));
            coachingRecords.forEach((cr) => queueDelete('coachingRecords', cr.id));
            violationRecords.forEach((vr) => queueDelete('violationRecords', vr.id));
            pointSummaries.forEach((ps) => queueDelete('studentPointSummaries', ps.id));
          }

          if (targets.teachers) {
            teachers.forEach((t) => queueDelete('teachers', t.id));
            classes.forEach((c) => {
              if (c.homeroomTeacherId || c.homeroomTeacherName || c.homeroomTeacherUid) {
                ops.push((batch) =>
                  batch.update(doc(db, 'classes', c.id), {
                    homeroomTeacherId: '',
                    homeroomTeacherName: '',
                    homeroomTeacherUid: '',
                    updatedAt: serverTimestamp(),
                  })
                );
              }
            });
          }

          if (targets.violations) {
            violationRecords.forEach((vr) => queueDelete('violationRecords', vr.id));
            violationsMaster.forEach((vm) => queueDelete('violationsMaster', vm.id));
            pointSummaries.forEach((ps) => queueDelete('studentPointSummaries', ps.id));
          }

          const CHUNK_SIZE = 400;
          for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
            const batch = writeBatch(db);
            const slice = ops.slice(i, i + CHUNK_SIZE);
            slice.forEach((fn) => fn(batch));
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'purgeSchoolData');
          return;
        }
      }

      await recordAuditLog(
        'HAPUS_SEMUA_DATA',
        'Pengaturan Hapus Data',
        `Menghapus data secara massal: ${deletedParts.join(', ')}.`
      );
      notify('success', `Berhasil menghapus: ${deletedParts.join(', ')}.`);
    },
    [
      appMode,
      classHistories,
      classes,
      coachingRecords,
      currentUser,
      notify,
      pointSummaries,
      recordAuditLog,
      students,
      teachers,
      updateSandboxStore,
      violationRecords,
      violationsMaster,
    ]
  );

  // Storage upload
  const uploadFileToStorage = useCallback(
    async (file: File, folder: string): Promise<string> => {
      if (appMode === 'sandbox') {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca berkas lokal.'));
          reader.readAsDataURL(file);
        });
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(storage, `${folder}/${Date.now()}_${safeName}`);
      await uploadBytes(storageRef, file);
      return getDownloadURL(storageRef);
    },
    [appMode]
  );

  const value: AppContextValue = {
    appMode,
    authReady,
    isOnline,
    currentUser,
    pendingActivationEmail,
    activeMenu,
    setActiveMenu,
    selectedStudentId,
    openStudentProfile,
    quickInputStudentId,
    openQuickInputForStudent,
    clearQuickInputStudentId,
    loginWithRoleCredentials,
    logout,
    resetSandboxData,
    users,
    userInvites,
    students,
    teachers,
    classes,
    academicYears,
    semesters,
    violationsMaster,
    violationRecords,
    classHistories,
    pointSummaries,
    coachingRecords,
    schoolSettings,
    promotionTransactions,
    auditLogs,
    pointsMap,
    loadingData,
    notify,
    seedFirestoreInitialData,
    saveStudent,
    bulkImportStudents,
    toggleStudentStatus,
    saveTeacher,
    bulkImportTeachers,
    saveClass,
    bulkImportClasses,
    saveViolationMaster,
    bulkImportViolationsMaster,
    createViolationRecord,
    createBulkViolationRecords,
    updateViolationRecord,
    createCoachingRecord,
    updateCoachingRecord,
    saveAcademicYear,
    activateAcademicYear,
    archiveAcademicYear,
    saveSemester,
    activateSemester,
    saveSchoolSettings,
    updateAccumulationPolicy,
    updatePointThresholds,
    executeMassPromotion,
    executeManualPromotion,
    revertPromotionTransaction,
    saveUserOrInvite,
    removeAdminAccess,
    saveDashboardPreferences,
    reconcileAllPointSummaries,
    purgeSchoolData,
    uploadFileToStorage,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppContext.Provider>
  );
};
