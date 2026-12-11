import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, Cloud, CloudOff, LogIn, LogOut, RefreshCw, UploadCloud } from 'lucide-react';
import { CompactReceiptModal } from './components/CompactReceiptModal';
import { CustomersView } from './components/CustomersView';
import { FinanceView } from './components/FinanceView';
import { OrdersView } from './components/OrdersView';
import { TopNav, type AppTab } from './components/TopNav';
import { TotemView } from './components/TotemView';
import { WorkshopSettingsView } from './components/WorkshopSettingsView';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import type {
  Customer,
  Employee,
  FinancialTransaction,
  OrderStatus,
  PaymentMethod,
  PayrollEntry,
  ServiceOrder,
  WorkshopDatabase,
  WorkshopSettings,
} from './types/workshop';
import {
  ensureUserAndWorkshop,
  fetchWorkshopDatabaseFromFirestore,
  markOrderPaidInFirestore,
  permanentlyDeleteCustomerInFirestore,
  permanentlyDeleteOrderInFirestore,
  saveCustomerToFirestore,
  saveEmployeeToFirestore,
  saveOrderToFirestore,
  savePayrollEntryToFirestore,
  saveTransactionToFirestore,
  saveWorkshopSettingsToFirestore,
  setCustomerDeletedAtInFirestore,
  setOrderDeletedAtInFirestore,
  updateOrderStatusInFirestore,
  uploadLocalDatabaseToCloud,
} from './utils/firestoreSync';
import {
  loadWorkshopDatabase,
  resetWorkshopDatabase,
  saveWorkshopDatabase,
} from './utils/storage';
import { getTrashRetentionStatus } from './utils/workshopLogic';

export default function App() {
  const [db, setDb] = useState<WorkshopDatabase>(() => loadWorkshopDatabase());
  const [activeTab, setActiveTab] = useState<AppTab>('totem');
  const [preselectedCustomerId, setPreselectedCustomerId] = useState<string | undefined>(
    undefined
  );
  const [receiptOrder, setReceiptOrder] = useState<ServiceOrder | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [cloudEmpty, setCloudEmpty] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    saveWorkshopDatabase(db);
  }, [db]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const runCloudTask = useCallback(async (task: () => Promise<void>) => {
    try {
      await task();
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  }, []);

  const syncFromCloud = useCallback(async (currentUser: User) => {
    setSyncBusy(true);
    try {
      const currentLocal = loadWorkshopDatabase();
      const wsId = await ensureUserAndWorkshop(currentUser, currentLocal.settings);
      setWorkshopId(wsId);

      const result = await fetchWorkshopDatabaseFromFirestore(
        wsId,
        currentLocal.settings,
        currentLocal.services
      );
      setCloudEmpty(result.isEmpty);
      if (!result.isEmpty) {
        setDb(result.db);
      } else {
        setDb((prev) => ({
          ...prev,
          settings: result.db.settings,
        }));
      }
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setSyncBusy(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void syncFromCloud(firebaseUser);
      } else {
        setWorkshopId(null);
        setCloudEmpty(false);
      }
    });
    return () => unsubscribe();
  }, [syncFromCloud]);

  const handleGoogleLogin = async () => {
    try {
      await signInWithGoogle();
      showToast('Conta Google conectada à oficina.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao conectar conta Google.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Não foi possível abrir o login Google. Verifique bloqueio de pop-ups.');
      }
    }
  };

  const handleGoogleLogout = async () => {
    await signOutUser();
    showToast('Sessão encerrada. Modo local ativo.');
  };

  const handleUploadCurrentToCloud = async () => {
    if (!user || !workshopId) return;
    setSyncBusy(true);
    try {
      await uploadLocalDatabaseToCloud(workshopId, user.uid, db);
      await saveWorkshopSettingsToFirestore(workshopId, db.settings);
      setCloudEmpty(false);
      showToast('Dados enviados e sincronizados com a nuvem!');
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setSyncBusy(false);
    }
  };

  const hasLocalRecords =
    db.customers.length > 0 ||
    db.orders.length > 0 ||
    db.employees.length > 0 ||
    db.transactions.length > 0;

  const isCloudConnected = Boolean(authReady && user && workshopId);

  const handleCreateOrder = ({
    order,
    newCustomer,
  }: {
    order: ServiceOrder;
    newCustomer?: Customer;
  }) => {
    setDb((prev) => ({
      ...prev,
      customers: newCustomer ? [newCustomer, ...prev.customers] : prev.customers,
      orders: [order, ...prev.orders],
    }));
    setPreselectedCustomerId(undefined);
    setReceiptOrder(order);
    showToast(`${order.orderNumber} registrada com sucesso.`);

    if (isCloudConnected && user && workshopId) {
      setCloudEmpty(false);
      void runCloudTask(async () => {
        if (newCustomer) {
          await saveCustomerToFirestore(workshopId, user.uid, newCustomer);
        }
        await saveOrderToFirestore(workshopId, user.uid, order);
      });
    }
  };

  const handleSaveCustomer = (saved: Customer) => {
    setDb((prev) => {
      const exists = prev.customers.some((c) => c.id === saved.id);
      return {
        ...prev,
        customers: exists
          ? prev.customers.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...prev.customers],
      };
    });
    showToast(`Cliente ${saved.name} salvo com sucesso.`);

    if (isCloudConnected && user && workshopId) {
      setCloudEmpty(false);
      void runCloudTask(() => saveCustomerToFirestore(workshopId, user.uid, saved));
    }
  };

  const handleStartOrderForCustomer = (customer: Customer) => {
    setPreselectedCustomerId(customer.id);
    setActiveTab('totem');
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: OrderStatus) => {
    const today = new Date().toISOString().slice(0, 10);
    const existing = db.orders.find((o) => o.id === orderId);
    const completedAt =
      nextStatus === 'pronto' || nextStatus === 'entregue'
        ? existing?.completedAt ?? today
        : existing?.completedAt;

    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: nextStatus,
              completedAt:
                nextStatus === 'pronto' || nextStatus === 'entregue'
                  ? o.completedAt ?? today
                  : o.completedAt,
            }
          : o
      ),
    }));
    showToast('Situação da ordem de serviço atualizada.');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        updateOrderStatusInFirestore(workshopId, orderId, nextStatus, completedAt)
      );
    }
  };

  const handleMarkOrderPaid = (orderId: string, method: PaymentMethod) => {
    const today = new Date().toISOString().slice(0, 10);
    const existing = db.orders.find((o) => o.id === orderId);
    const completedAt = existing?.completedAt ?? today;

    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paid: true,
              paymentMethod: method,
              completedAt: o.completedAt ?? today,
            }
          : o
      ),
    }));
    showToast('Pagamento quitado e contabilizado no faturamento.');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        markOrderPaidInFirestore(workshopId, orderId, method, completedAt)
      );
    }
  };

  const handleAddTransaction = (tx: FinancialTransaction) => {
    setDb((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
    }));
    showToast('Movimentação financeira registrada.');

    if (isCloudConnected && user && workshopId) {
      setCloudEmpty(false);
      void runCloudTask(() => saveTransactionToFirestore(workshopId, user.uid, tx));
    }
  };

  const handleAddPayrollEntry = (entry: PayrollEntry) => {
    setDb((prev) => ({
      ...prev,
      payrollEntries: [entry, ...prev.payrollEntries],
    }));
    showToast(`Lançamento registrado para ${entry.employeeName}.`);

    if (isCloudConnected && user && workshopId) {
      setCloudEmpty(false);
      void runCloudTask(() => savePayrollEntryToFirestore(workshopId, user.uid, entry));
    }
  };

  const handleAddEmployee = (employee: Employee) => {
    setDb((prev) => ({
      ...prev,
      employees: [...prev.employees, employee],
    }));
    showToast(`Colaborador ${employee.name} adicionado.`);

    if (isCloudConnected && user && workshopId) {
      setCloudEmpty(false);
      void runCloudTask(() => saveEmployeeToFirestore(workshopId, user.uid, employee));
    }
  };

  const handleSaveSettings = (nextSettings: WorkshopSettings) => {
    setDb((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
    showToast('Configurações da oficina atualizadas.');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() => saveWorkshopSettingsToFirestore(workshopId, nextSettings));
    }
  };

  const handleResetRecords = () => {
    const clean = resetWorkshopDatabase(db.settings);
    setDb(clean);
    setReceiptOrder(null);
    setPreselectedCustomerId(undefined);
    showToast('Lançamentos zerados com sucesso.');
  };

  const handleSoftDeleteCustomer = (customerId: string) => {
    const deletedAt = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId ? { ...c, deletedAt } : c
      ),
    }));
    if (preselectedCustomerId === customerId) {
      setPreselectedCustomerId(undefined);
    }
    showToast('Cliente movido para a Lixeira (mantido por 90 dias).');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        setCustomerDeletedAtInFirestore(workshopId, customerId, deletedAt)
      );
    }
  };

  const handleRestoreCustomer = (customerId: string) => {
    setDb((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId ? { ...c, deletedAt: undefined } : c
      ),
    }));
    showToast('Cliente restaurado com sucesso.');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        setCustomerDeletedAtInFirestore(workshopId, customerId, undefined)
      );
    }
  };

  const handlePermanentDeleteCustomer = (customerId: string) => {
    const target = db.customers.find((c) => c.id === customerId);
    if (!target || !getTrashRetentionStatus(target.deletedAt).canPermanentlyDelete) {
      showToast('Exclusão definitiva liberada somente após 90 dias na lixeira.');
      return;
    }
    setDb((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== customerId),
    }));
    showToast('Cliente excluído definitivamente.');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        permanentlyDeleteCustomerInFirestore(workshopId, customerId)
      );
    }
  };

  const handleSoftDeleteOrder = (orderId: string) => {
    const deletedAt = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, deletedAt } : o
      ),
    }));
    if (receiptOrder?.id === orderId) {
      setReceiptOrder(null);
    }
    showToast('Ordem de serviço movida para a Lixeira (mantida por 90 dias).');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        setOrderDeletedAtInFirestore(workshopId, orderId, deletedAt)
      );
    }
  };

  const handleRestoreOrder = (orderId: string) => {
    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, deletedAt: undefined } : o
      ),
    }));
    showToast('Ordem de serviço restaurada com sucesso.');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        setOrderDeletedAtInFirestore(workshopId, orderId, undefined)
      );
    }
  };

  const handlePermanentDeleteOrder = (orderId: string) => {
    const target = db.orders.find((o) => o.id === orderId);
    if (!target || !getTrashRetentionStatus(target.deletedAt).canPermanentlyDelete) {
      showToast('Exclusão definitiva liberada somente após 90 dias na lixeira.');
      return;
    }
    setDb((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== orderId),
    }));
    showToast('Ordem de serviço excluída definitivamente.');

    if (isCloudConnected && workshopId) {
      void runCloudTask(() =>
        permanentlyDeleteOrderInFirestore(workshopId, orderId)
      );
    }
  };

  const activeCustomers = db.customers.filter((c) => !c.deletedAt);
  const activeOrders = db.orders.filter((o) => !o.deletedAt);

  const receiptCustomer = receiptOrder
    ? db.customers.find((c) => c.id === receiptOrder.customerId)
    : undefined;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-20 md:pb-10">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickNewOrder={() => {
          setPreselectedCustomerId(undefined);
          setActiveTab('totem');
        }}
        settings={db.settings}
      />

      <main className="no-print flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {/* Cloud Sync Bar */}
        <div className="mb-5 bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {!authReady ? (
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Verificando conexão com a nuvem...</span>
            </div>
          ) : !user ? (
            <>
              <div className="flex items-center gap-2.5 text-xs text-slate-600 min-w-0">
                <CloudOff className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-slate-900">Modo Local</strong> — Dados salvos neste
                  aparelho. Conecte sua conta Google para backup e uso em múltiplos celulares.
                </span>
              </div>
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Conectar Nuvem (Google)</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 text-xs text-slate-700 min-w-0">
                <Cloud className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  <strong className="text-slate-900">Nuvem Conectada</strong> ({user.email})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {cloudEmpty && hasLocalRecords ? (
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={handleUploadCurrentToCloud}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <UploadCloud className="w-4 h-4" aria-hidden="true" />
                    <span>{syncBusy ? 'Enviando...' : 'Enviar Dados Locais para Nuvem'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={() => void syncFromCloud(user)}
                    className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{syncBusy ? 'Sincronizando...' : 'Atualizar da Nuvem'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleGoogleLogout}
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sair</span>
                </button>
              </div>
            </>
          )}
        </div>

        {activeTab === 'totem' && (
          <TotemView
            customers={activeCustomers}
            employees={db.employees}
            preselectedCustomerId={preselectedCustomerId}
            onCreateOrder={handleCreateOrder}
          />
        )}

        {activeTab === 'agenda' && (
          <OrdersView
            orders={db.orders}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onMarkOrderPaid={handleMarkOrderPaid}
            onOpenReceipt={(order) => setReceiptOrder(order)}
            onGoToTotem={() => setActiveTab('totem')}
            onSoftDeleteOrder={handleSoftDeleteOrder}
            onRestoreOrder={handleRestoreOrder}
            onPermanentDeleteOrder={handlePermanentDeleteOrder}
          />
        )}

        {activeTab === 'clientes' && (
          <CustomersView
            customers={db.customers}
            onSaveCustomer={handleSaveCustomer}
            onStartOrderForCustomer={handleStartOrderForCustomer}
            onSoftDeleteCustomer={handleSoftDeleteCustomer}
            onRestoreCustomer={handleRestoreCustomer}
            onPermanentDeleteCustomer={handlePermanentDeleteCustomer}
          />
        )}

        {activeTab === 'financeiro' && (
          <FinanceView
            orders={activeOrders}
            transactions={db.transactions}
            employees={db.employees}
            payrollEntries={db.payrollEntries}
            onAddTransaction={handleAddTransaction}
            onAddPayrollEntry={handleAddPayrollEntry}
            onAddEmployee={handleAddEmployee}
          />
        )}

        {activeTab === 'config' && (
          <WorkshopSettingsView
            settings={db.settings}
            onSaveSettings={handleSaveSettings}
            onResetRecords={handleResetRecords}
          />
        )}
      </main>

      {/* Compact Single-Page Receipt Modal */}
      {receiptOrder && (
        <CompactReceiptModal
          order={receiptOrder}
          customer={receiptCustomer}
          settings={db.settings}
          onClose={() => setReceiptOrder(null)}
        />
      )}

      {/* Non-intrusive Action Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 md:bottom-6 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 max-w-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
