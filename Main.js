
(function () {
  'use strict'

  const STORAGE_KEYS = {
    USERS: 'kgl_users',
    CURRENT_USER: 'kgl_current_user',
    SESSION_LOGS: 'kgl_session_logs',
    SALES: 'kgl_sales_records',
    PROCUREMENT: 'kgl_procurement_records'
  };

  const ROLES = {
    ADMIN: 'Admin',
    MANAGER: 'Manager',
    DIRECTOR: 'Director',
    AGENT: 'Agent'
  };

  const PAGES = {
    LOGIN: 'login',
    DASHBOARD: 'dashboard',
    SALES: 'sales',
    PROCUREMENT: 'procurement',
    REPORTS: 'reports'
  }

  const ROLE_ACCESS = {
    [ROLES.ADMIN]: [PAGES.DASHBOARD, PAGES.SALES, PAGES.PROCUREMENT, PAGES.REPORTS],
    [ROLES.MANAGER]: [PAGES.DASHBOARD, PAGES.SALES, PAGES.PROCUREMENT],
    [ROLES.DIRECTOR]: [PAGES.DASHBOARD, PAGES.REPORTS],
    [ROLES.AGENT]: [PAGES.DASHBOARD, PAGES.SALES]
  }

  function saveToStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('Failed to save to storage', key, e);
    }
  }

  function loadFromStorage(key, defaultValue) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return defaultValue;
      return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to load from storage', key, e);
      return defaultValue;
    }
  }

  function generateId(prefix) {
    const random = Math.floor(Math.random() * 1e6)
      .toString()
      .padStart(6, '0');
    return `${prefix}-${Date.now()}-${random}`;
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString();
  }

  function formatDateOnly(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString();
  }

  function getTodayWithoutTime() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function normalizeDateOnly(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }

  function money(value) {
    if (value == null || value === '') return '0.00';
    const num = Number(value);
    if (Number.isNaN(num)) return String(value);
    return num.toFixed(2);
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function createCell(text) {
    const td = document.createElement('td');
    td.textContent = text != null ? String(text) : ''
    return td
  }

  function clearElement(el) {
    if (!el) return;
    while (el.firstChild) {
      el.removeChild(el.firstChild)
    }
  }

  const Auth = {
    seedDefaultUsers() {
      const existing = loadFromStorage(STORAGE_KEYS.USERS, null);
      if (Array.isArray(existing) && existing.length > 0) return;

      const defaults = [
        {
          username: 'admin',
          password: 'admin123',
          name: 'System Admin',
          role: ROLES.ADMIN
        },
        {
          username: 'manager1',
          password: 'manager123',
          name: 'Main Manager',
          role: ROLES.MANAGER
        },
        {
          username: 'director1',
          password: 'director123',
          name: 'Company Director',
          role: ROLES.DIRECTOR
        },
        {
          username: 'agent1',
          password: 'agent123',
          name: 'Sales Agent',
          role: ROLES.AGENT
        }
      ];

      saveToStorage(STORAGE_KEYS.USERS, defaults);
    },

    getUsers() {
      return loadFromStorage(STORAGE_KEYS.USERS, []);
    },

    getCurrentUser() {
      return loadFromStorage(STORAGE_KEYS.CURRENT_USER, null);
    },

    setCurrentUser(user) {
      saveToStorage(STORAGE_KEYS.CURRENT_USER, user);
    },

    clearCurrentUser() {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    },

    login(username, password) {
      const users = this.getUsers();
      const user = users.find(
        (u) => u.username.toLowerCase() === String(username).toLowerCase()
      );
      if (!user || user.password !== password) {
        return null;
      }

      const agentId = generateId('AGENT');
      const sessionId = generateId('SESSION');
      const loginTime = new Date().toISOString();

      SessionLogs.startSession({
        sessionId,
        agentId,
        agentName: user.name,
        agentRole: user.role,
        timeIn: loginTime
      });

      const currentUser = {
        username: user.username,
        name: user.name,
        role: user.role,
        agentId,
        sessionId,
        loginTime
      };

      this.setCurrentUser(currentUser);
      return currentUser;
    },

    logout() {
      const current = this.getCurrentUser();
      if (current && current.sessionId) {
        SessionLogs.endSession(current.sessionId);
      }
      this.clearCurrentUser();
    },

    userCanAccessPage(user, pageKey) {
      if (!user) return false;
      const allowedPages = ROLE_ACCESS[user.role] || [];
      return allowedPages.includes(pageKey);
    },

    requireLoginForPage(pageKey) {
      const current = this.getCurrentUser();
      if (!current) {
        redirectToLogin();
        return null;
      }
      if (!this.userCanAccessPage(current, pageKey)) {
        alert('You do not have permission to view this page.');
       
        if (this.userCanAccessPage(current, PAGES.DASHBOARD)) {
          redirectToPage('Dashboard.html');
        } else {
          redirectToLogin();
        }
        return null
      }
      return current
    }
  }

  // ------------------------------
  // Session logs (login / logout monitor)
  // ------------------------------

  const SessionLogs = {
    getAll() {
      return loadFromStorage(STORAGE_KEYS.SESSION_LOGS, []);
    },

    saveAll(list) {
      saveToStorage(STORAGE_KEYS.SESSION_LOGS, list);
    },

    startSession({ sessionId, agentId, agentName, agentRole, timeIn }) {
      const logs = this.getAll();
      logs.push({
        sessionId,
        agentId,
        agentName,
        agentRole,
        activities: ['Logged in'],
        timeIn,
        timeOut: null
      });
      this.saveAll(logs);
    },

    endSession(sessionId) {
      const logs = this.getAll();
      const log = logs.find((l) => l.sessionId === sessionId);
      if (log) {
        log.timeOut = new Date().toISOString();
        log.activities.push('Logged out');
        this.saveAll(logs);
      }
    },

    addActivity(sessionId, description) {
      if (!sessionId) return;
      const logs = this.getAll();
      const log = logs.find((l) => l.sessionId === sessionId);
      if (log) {
        log.activities.push(description);
        this.saveAll(logs);
      }
    }
  };

  // ------------------------------
  // Sales store
  // ------------------------------

  const SalesStore = {
    getAll() {
      return loadFromStorage(STORAGE_KEYS.SALES, []);
    },

    saveAll(list) {
      saveToStorage(STORAGE_KEYS.SALES, list);
    },

    addSale(record, currentUser) {
      const all = this.getAll();
      const now = new Date().toISOString();
      const sale = {
        id: record.id || generateId('SALE'),
        type: record.type, // 'cash' or 'credit'
        productName: record.productName || '',
        quantity: Number(record.quantity) || 0,
        amount: Number(record.amount) || 0,
        creditAmount:
          record.type === 'credit' ? Number(record.creditAmount) || 0 : 0,
        dueDate:
          record.type === 'credit'
            ? normalizeDateOnly(record.dueDate)
            : null,
        customerName: record.customerName || '',
        customerPhone: record.customerPhone || '',
        customerEmail: record.customerEmail || '',
        customerAddress: record.customerAddress || '',
        agentName: record.agentName || (currentUser && currentUser.name) || '',
        createdAt: now,
        status: 'open', // 'open' | 'completed' | 'deleted'
        alerted: false
      };
      all.push(sale);
      this.saveAll(all);
      if (currentUser && currentUser.sessionId) {
        SessionLogs.addActivity(
          currentUser.sessionId,
          `Recorded ${sale.type} sale ${sale.id}`
        );
      }
      return sale;
    },

    markCompleted(saleId, currentUser) {
      const all = this.getAll();
      const sale = all.find((s) => s.id === saleId);
      if (sale) {
        sale.status = 'completed';
        this.saveAll(all);
        if (currentUser && currentUser.sessionId) {
          SessionLogs.addActivity(
            currentUser.sessionId,
            `Completed credit sale ${sale.id}`
          );
        }
      }
    },

    markDeleted(saleId, currentUser) {
      const all = this.getAll();
      const sale = all.find((s) => s.id === saleId);
      if (sale) {
        sale.status = 'deleted';
        this.saveAll(all);
        if (currentUser && currentUser.sessionId) {
          SessionLogs.addActivity(
            currentUser.sessionId,
            `Deleted sale ${sale.id} from dashboard`
          );
        }
      }
    }
  };

  // ------------------------------
  // Procurement store
  // ------------------------------

  const ProcurementStore = {
    getAll() {
      return loadFromStorage(STORAGE_KEYS.PROCUREMENT, []);
    },

    saveAll(list) {
      saveToStorage(STORAGE_KEYS.PROCUREMENT, list);
    },

    addRecord(record, currentUser) {
      const all = this.getAll();
      const now = new Date().toISOString();
      const rec = {
        id: record.id || generateId('INV'),
        productName: record.productName || '',
        quantity: Number(record.quantity) || 0,
        totalAmount: Number(record.totalAmount) || 0,
        supplier: record.supplier || '',
        managerName:
          record.managerName || (currentUser && currentUser.name) || '',
        createdAt: now,
        status: 'active' // 'active' | 'deleted'
      };
      all.push(rec);
      this.saveAll(all);
      if (currentUser && currentUser.sessionId) {
        SessionLogs.addActivity(
          currentUser.sessionId,
          `Recorded procurement ${rec.id}`
        );
      }
      return rec;
    },

    markDeleted(id, currentUser) {
      const all = this.getAll();
      const rec = all.find((r) => r.id === id);
      if (rec) {
        rec.status = 'deleted';
        this.saveAll(all);
        if (currentUser && currentUser.sessionId) {
          SessionLogs.addActivity(
            currentUser.sessionId,
            `Deleted procurement ${rec.id} from dashboard`
          );
        }
      }
    }
  };

  // ------------------------------
  // UI helpers: Modals & Alerts
  // ------------------------------

  function createOverlay() {
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.backgroundColor = 'rgba(0,0,0,0.4)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '9999';
    return overlay;
  }

  function createModalContainer() {
    const box = document.createElement('div');
    box.style.backgroundColor = '#fff';
    box.style.padding = '20px';
    box.style.borderRadius = '8px';
    box.style.maxWidth = '480px';
    box.style.width = '100%';
    box.style.boxShadow = '0 10px 25px rgba(0,0,0,0.25)';
    box.style.fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    return box;
  }

  function showCreditDueAlert(record) {
    const overlay = createOverlay();
    const box = createModalContainer();

    const title = document.createElement('h2');
    title.textContent = 'Credit Payment Due';
    title.style.marginTop = '0';

    const p = document.createElement('p');
    p.textContent =
      'The following credit sale has reached its due date. Review the customer details below.';

    const info = document.createElement('div');
    info.style.fontSize = '0.9rem';
    info.style.margin = '10px 0 16px';
    info.innerHTML =
      `<strong>Customer:</strong> ${record.customerName || '-'}<br>` +
      `<strong>Phone:</strong> ${record.customerPhone || '-'}<br>` +
      `<strong>Email:</strong> ${record.customerEmail || '-'}<br>` +
      `<strong>Address:</strong> ${record.customerAddress || '-'}<br>` +
      `<strong>Product:</strong> ${record.productName || '-'}<br>` +
      `<strong>Quantity:</strong> ${record.quantity}<br>` +
      `<strong>Amount Due:</strong> ${money(record.creditAmount || record.amount)}`;

    const btnRow = document.createElement('div');
    btnRow.style.display = 'flex';
    btnRow.style.justifyContent = 'flex-end';
    btnRow.style.gap = '8px';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.padding = '6px 14px';
    cancelBtn.onclick = () => {
      document.body.removeChild(overlay);
    };

    const contactBtn = document.createElement('button');
    contactBtn.textContent = 'Contact Customer';
    contactBtn.style.padding = '6px 14px';
    contactBtn.style.backgroundColor = '#2563eb';
    contactBtn.style.color = '#fff';
    contactBtn.style.border = 'none';
    contactBtn.style.borderRadius = '4px';
    contactBtn.onclick = () => {
      btnRow.style.display = 'none';

      const choiceRow = document.createElement('div');
      choiceRow.style.display = 'flex';
      choiceRow.style.justifyContent = 'flex-end';
      choiceRow.style.gap = '8px';

      const phoneBtn = document.createElement('button');
      phoneBtn.textContent = 'Phone Call';
      phoneBtn.style.padding = '6px 12px';
      phoneBtn.onclick = () => {
        if (record.customerPhone) {
          // Let the device handle phone links
          window.location.href = `tel:${record.customerPhone}`;
        } else {
          alert('No phone number recorded for this customer.');
        }
        document.body.removeChild(overlay);
      };

      const emailBtn = document.createElement('button');
      emailBtn.textContent = 'Email';
      emailBtn.style.padding = '6px 12px';
      emailBtn.onclick = () => {
        if (record.customerEmail) {
          const subject = encodeURIComponent('Payment Due Reminder');
          const body = encodeURIComponent(
            `Dear ${record.customerName || 'Customer'},\n\n` +
              `This is a reminder that your payment is due for product "${record.productName}" ` +
              `with amount ${money(record.creditAmount || record.amount)}.\n\n` +
              'Kind regards,\nKGL Team'
          );
          window.location.href = `mailto:${record.customerEmail}?subject=${subject}&body=${body}`;
        } else {
          alert('No email recorded for this customer.');
        }
        document.body.removeChild(overlay);
      };

      choiceRow.appendChild(phoneBtn);
      choiceRow.appendChild(emailBtn);
      box.appendChild(choiceRow);
    };

    btnRow.appendChild(cancelBtn);
    btnRow.appendChild(contactBtn);

    box.appendChild(title);
    box.appendChild(p);
    box.appendChild(info);
    box.appendChild(btnRow);

    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }

  // ------------------------------
  // Rendering helpers
  // ------------------------------

  function renderUserInfo(currentUser) {
    const container = byId('user--info');
    if (!container || !currentUser) return;
    const nameSpan = container.querySelector('.user-name');
    const roleSpan = container.querySelector('.user-role');
    const img = container.querySelector('img');
    if (nameSpan) nameSpan.textContent = currentUser.name;
    if (roleSpan) roleSpan.textContent = currentUser.role;
    if (img) {
      // Optionally pick different stickers per role in future
      img.alt = 'User Photo';
      if (!img.src || img.src.endsWith('/')) {
        img.src = 'userphoto.png';
      }
    }
  }

  function renderSalesOnSalesPage() {
    // Match actual table bodies in Sales.html
    const cashBody = byId('cashSalesBody');
    const creditBody = byId('creditSalesBody');
    if (!cashBody && !creditBody) return;

    const all = SalesStore.getAll().filter((s) => s.status !== 'deleted');

    if (cashBody) clearElement(cashBody);
    if (creditBody) clearElement(creditBody);

    all.forEach((sale) => {
      const actionTd = document.createElement('td');
      const viewBtn = document.createElement('button');
      viewBtn.textContent = 'View';
      viewBtn.onclick = () => showSaleDetails(sale);
      actionTd.appendChild(viewBtn);

      if (sale.type === 'cash' && cashBody) {
        // Cash: Product ID, Product, Quantity, Amount, Agent, Action
        const tr = document.createElement('tr');
        tr.appendChild(createCell(sale.id));
        tr.appendChild(createCell(sale.productName));
        tr.appendChild(createCell(sale.quantity));
        tr.appendChild(createCell(money(sale.amount)));
        tr.appendChild(createCell(sale.agentName));
        tr.appendChild(actionTd);
        cashBody.appendChild(tr);
      } else if (sale.type === 'credit' && creditBody) {
        // Credit: Product ID, Product, Quantity, Credit Amount, Due Date, Agent, Action
        const tr = document.createElement('tr');
        tr.appendChild(createCell(sale.id));
        tr.appendChild(createCell(sale.productName));
        tr.appendChild(createCell(sale.quantity));
        tr.appendChild(createCell(money(sale.creditAmount)));
        tr.appendChild(createCell(formatDateOnly(sale.dueDate)));
        tr.appendChild(createCell(sale.agentName));
        tr.appendChild(actionTd);
        creditBody.appendChild(tr);
      }
    });
  }

  function renderSalesOnDashboard(currentUser) {
    // Match Dashboard.html sales table body
    const tbody = byId('sales-body');
    if (!tbody) return;
    clearElement(tbody);

    const all = SalesStore.getAll().filter((s) => s.status !== 'deleted');

    all.forEach((sale) => {
      const tr = document.createElement('tr');

      tr.appendChild(createCell(sale.id));
      tr.appendChild(createCell(sale.productName));

      const amount =
        sale.type === 'cash'
          ? money(sale.amount)
          : money(sale.creditAmount || sale.amount);
      tr.appendChild(createCell(amount));

      tr.appendChild(createCell(sale.type === 'cash' ? amount : '0.00'));
      tr.appendChild(createCell(sale.type === 'credit' ? amount : '0.00'));
      tr.appendChild(createCell(formatDateOnly(sale.dueDate)));

      const createdAt = sale.createdAt || '';
      tr.appendChild(createCell(formatDateOnly(createdAt)));

      const createdDateObj = createdAt ? new Date(createdAt) : null;
      const timeStr = createdDateObj
        ? createdDateObj.toLocaleTimeString()
        : '';
      tr.appendChild(createCell(timeStr));

      tr.appendChild(createCell(sale.agentName));

      const actionTd = document.createElement('td');

      const viewBtn = document.createElement('button');
      viewBtn.textContent = 'View';
      viewBtn.onclick = () => showSaleDetails(sale);
      actionTd.appendChild(viewBtn);

      if (sale.type === 'credit' && sale.status !== 'completed') {
        const completeBtn = document.createElement('button');
        completeBtn.textContent = 'Complete';
        completeBtn.style.marginLeft = '4px';
        completeBtn.onclick = () => {
          if (confirm('Mark this credit sale as completed?')) {
            SalesStore.markCompleted(sale.id, currentUser);
            renderSalesOnDashboard(currentUser);
          }
        };
        actionTd.appendChild(completeBtn);
      }

      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.style.marginLeft = '4px';
      deleteBtn.onclick = () => {
        if (confirm('Delete this sale from the dashboard?')) {
          SalesStore.markDeleted(sale.id, currentUser);
          renderSalesOnDashboard(currentUser);
        }
      };
      actionTd.appendChild(deleteBtn);

      tr.appendChild(actionTd);
      tbody.appendChild(tr);
    });
  }

  function renderProcurementOnProcurementPage() {
    // Match Procurement.html table body
    const tbody = byId('procTableBody');
    if (!tbody) return;
    clearElement(tbody);

    const all = ProcurementStore.getAll().filter((r) => r.status !== 'deleted');

    all.forEach((rec) => {
      const tr = document.createElement('tr');
      tr.appendChild(createCell(rec.id));
      tr.appendChild(createCell(rec.productName));
      tr.appendChild(createCell(rec.quantity));
      tr.appendChild(createCell(money(rec.totalAmount)));
      tr.appendChild(createCell(rec.supplier));
      tr.appendChild(createCell(rec.managerName));

      const createdAt = rec.createdAt || '';
      tr.appendChild(createCell(formatDateOnly(createdAt)));
      const createdDateObj = createdAt ? new Date(createdAt) : null;
      const timeStr = createdDateObj
        ? createdDateObj.toLocaleTimeString()
        : '';
      tr.appendChild(createCell(timeStr));

      const actionTd = document.createElement('td');
      const viewBtn = document.createElement('button');
      viewBtn.textContent = 'View';
      viewBtn.onclick = () => showProcurementDetails(rec);
      actionTd.appendChild(viewBtn);
      tr.appendChild(actionTd);

      tbody.appendChild(tr);
    });
  }

  function renderProcurementOnDashboard(currentUser) {
    // Match Dashboard.html procurement table body
    const tbody = byId('procurement-body');
    if (!tbody) return;
    clearElement(tbody);

    const all = ProcurementStore.getAll().filter((r) => r.status !== 'deleted');

    all.forEach((rec) => {
      const tr = document.createElement('tr');
      tr.appendChild(createCell(rec.id));
      tr.appendChild(createCell(rec.productName));
      tr.appendChild(createCell(rec.quantity));
      tr.appendChild(createCell(money(rec.totalAmount)));
      tr.appendChild(createCell(rec.supplier));
      tr.appendChild(createCell(rec.managerName));

      const createdAt = rec.createdAt || '';
      tr.appendChild(createCell(formatDateOnly(createdAt)));
      const createdDateObj = createdAt ? new Date(createdAt) : null;
      const timeStr = createdDateObj
        ? createdDateObj.toLocaleTimeString()
        : '';
      tr.appendChild(createCell(timeStr));

      const actionTd = document.createElement('td');

      const viewBtn = document.createElement('button');
      viewBtn.textContent = 'View';
      viewBtn.onclick = () => showProcurementDetails(rec);
      actionTd.appendChild(viewBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.style.marginLeft = '4px';
      deleteBtn.onclick = () => {
        if (confirm('Delete this procurement record from the dashboard?')) {
          ProcurementStore.markDeleted(rec.id, currentUser);
          renderProcurementOnDashboard(currentUser);
        }
      };
      actionTd.appendChild(deleteBtn);

      tr.appendChild(actionTd);
      tbody.appendChild(tr);
    });
  }

  function generateReceipt(sale) {
    const typeLabel = sale.type === 'cash' ? 'CASH SALE' : 'CREDIT SALE';
    const receiptLines = [
      '----------------------------------------',
      '       KARIBU GROCERIES LTD',
      '           RECEIPT',
      '----------------------------------------',
      `Type: ${typeLabel}`,
      `Receipt / Product ID: ${sale.id}`,
      `Date & Time: ${formatDateTime(sale.createdAt)}`,
      '----------------------------------------',
      `Product: ${sale.productName}`,
      `Quantity: ${sale.quantity}`,
      `Amount: ${money(
        sale.type === 'cash' ? sale.amount : sale.creditAmount || sale.amount
      )}`,
    ];
    if (sale.type === 'credit' && sale.dueDate) {
      receiptLines.push(`Due Date: ${formatDateOnly(sale.dueDate)}`);
      if (sale.customerName) receiptLines.push(`Customer: ${sale.customerName}`);
      if (sale.customerPhone) receiptLines.push(`Phone: ${sale.customerPhone}`);
      if (sale.customerEmail) receiptLines.push(`Email: ${sale.customerEmail}`);
    }
    receiptLines.push('----------------------------------------');
    receiptLines.push(`Served by: ${sale.agentName}`);
    receiptLines.push('----------------------------------------');
    receiptLines.push('Thank you for your business!');
    receiptLines.push('----------------------------------------');

    const receiptHtml =
      '<!DOCTYPE html><html><head><title>Receipt - ' +
      sale.id +
      '</title><style>body{font-family:monospace;max-width:320px;margin:20px auto;padding:16px;font-size:14px;} pre{white-space:pre-wrap;margin:0;}</style></head><body><pre>' +
      receiptLines.join('\n').replace(/</g, '&lt;') +
      '</pre><p><button onclick="window.print()">Print Receipt</button> <button onclick="window.close()">Close</button></p></body></html>';

    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.write(receiptHtml);
      printWin.document.close();
      printWin.focus();
    } else {
      alert('Receipt generated.\n\n' + receiptLines.join('\n'));
    }
  }

  function showSaleDetails(sale) {
    const details =
      `Product ID: ${sale.id}\n` +
      `Product: ${sale.productName}\n` +
      `Quantity: ${sale.quantity}\n` +
      `Type: ${sale.type}\n` +
      `Amount: ${money(
        sale.type === 'cash' ? sale.amount : sale.creditAmount || sale.amount
      )}\n` +
      (sale.dueDate ? `Due Date: ${formatDateOnly(sale.dueDate)}\n` : '') +
      `Customer: ${sale.customerName}\n` +
      `Phone: ${sale.customerPhone}\n` +
      `Email: ${sale.customerEmail}\n` +
      `Address: ${sale.customerAddress}\n` +
      `Agent: ${sale.agentName}\n` +
      `Recorded: ${formatDateTime(sale.createdAt)}`;
    alert(details);
  }

  function showProcurementDetails(rec) {
    const details =
      `Invoice ID: ${rec.id}\n` +
      `Product: ${rec.productName}\n` +
      `Quantity: ${rec.quantity}\n` +
      `Total Amount: ${money(rec.totalAmount)}\n` +
      `Supplier: ${rec.supplier}\n` +
      `Manager: ${rec.managerName}\n` +
      `Recorded: ${formatDateTime(rec.createdAt)}`;
    alert(details);
  }

  function renderSessionLogsOnReports() {
    // Match Reports.html login monitor table body
    const tbody = byId('loginMonitorBody');
    if (!tbody) return;
    clearElement(tbody);

    const logs = SessionLogs.getAll();
    logs.forEach((log) => {
      const tr = document.createElement('tr');
      tr.appendChild(createCell(log.agentId));
      tr.appendChild(createCell(log.agentName));
      tr.appendChild(createCell(log.agentRole));
      tr.appendChild(createCell(log.activities.join(', ')));
      tr.appendChild(createCell(formatDateTime(log.timeIn)));
      tr.appendChild(createCell(formatDateTime(log.timeOut)));
      tbody.appendChild(tr);
    });
  }

  function renderReportsPageSummary() {
    const sales = SalesStore.getAll();
    const procurement = ProcurementStore.getAll();

    const salesTbody = byId('report-sales-tbody');
    const procTbody = byId('report-procurement-tbody');

    if (salesTbody) {
      clearElement(salesTbody);
      sales.forEach((sale) => {
        const tr = document.createElement('tr');
        tr.appendChild(createCell(sale.id));
        tr.appendChild(createCell(sale.productName));
        tr.appendChild(
          createCell(
            money(
              sale.type === 'cash'
                ? sale.amount
                : sale.creditAmount || sale.amount
            )
          )
        );
        tr.appendChild(createCell(sale.type === 'cash' ? money(sale.amount) : '0.00'));
        tr.appendChild(
          createCell(
            sale.type === 'credit'
              ? money(sale.creditAmount || sale.amount)
              : '0.00'
          )
        );
        tr.appendChild(createCell(formatDateOnly(sale.dueDate)));
        tr.appendChild(createCell(sale.agentName));
        salesTbody.appendChild(tr);
      });
    }

    if (procTbody) {
      clearElement(procTbody);
      procurement.forEach((rec) => {
        const tr = document.createElement('tr');
        tr.appendChild(createCell(rec.id));
        tr.appendChild(createCell(rec.productName));
        tr.appendChild(createCell(rec.quantity));
        tr.appendChild(createCell(money(rec.totalAmount)));
        tr.appendChild(createCell(rec.supplier));
        tr.appendChild(createCell(rec.managerName));
        procTbody.appendChild(tr);
      });
    }

    const totalSalesCash = sales
      .filter((s) => s.type === 'cash')
      .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const totalSalesCredit = sales
      .filter((s) => s.type === 'credit')
      .reduce(
        (sum, s) => sum + (Number(s.creditAmount || s.amount) || 0),
        0
      );
    const totalProcurement = procurement.reduce(
      (sum, r) => sum + (Number(r.totalAmount) || 0),
      0
    );

    const entrance = totalSalesCash + totalSalesCredit;
    const exit = totalProcurement;

    const setText = (id, value) => {
      const el = byId(id);
      if (el) el.textContent = value;
    };

    setText('total-sales-cash', money(totalSalesCash));
    setText('total-sales-credit', money(totalSalesCredit));
    setText('total-procurement', money(totalProcurement));
    setText('total-entrance', money(entrance));
    setText('total-exit', money(exit));
  }

  // ------------------------------
  // PDF Export (Reports)
  // ------------------------------

  function downloadPdfReport() {
    const jsPdfGlobal = window.jspdf;
    const JsPDF = jsPdfGlobal && jsPdfGlobal.jsPDF;

    if (!JsPDF) {
      alert(
        'PDF library (jsPDF) is not loaded. The browser print dialog will open and you can choose "Save as PDF".'
      );
      window.print();
      return;
    }

    const doc = new JsPDF();
    const sales = SalesStore.getAll();
    const procurement = ProcurementStore.getAll();

    const totalSalesCash = sales
      .filter((s) => s.type === 'cash')
      .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const totalSalesCredit = sales
      .filter((s) => s.type === 'credit')
      .reduce(
        (sum, s) => sum + (Number(s.creditAmount || s.amount) || 0),
        0
      );
    const totalProcurement = procurement.reduce(
      (sum, r) => sum + (Number(r.totalAmount) || 0),
      0
    );
    const entrance = totalSalesCash + totalSalesCredit;
    const exit = totalProcurement;

    let y = 10;

    doc.setFontSize(16);
    doc.text('KGL Project - Financial Report', 10, y);
    y += 10;

    doc.setFontSize(12);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 10, y);
    y += 8;

    doc.text('Summary Totals', 10, y);
    y += 6;
    doc.setFontSize(10);
    doc.text(`Total Cash Sales: ${money(totalSalesCash)}`, 10, y);
    y += 5;
    doc.text(`Total Credit Sales: ${money(totalSalesCredit)}`, 10, y);
    y += 5;
    doc.text(`Total Procurement (Exit): ${money(totalProcurement)}`, 10, y);
    y += 5;
    doc.text(`Entrance (Sales): ${money(entrance)}`, 10, y);
    y += 5;
    doc.text(`Exit (Procurement): ${money(exit)}`, 10, y);
    y += 10;

    function maybeAddPage() {
      if (y > 280) {
        doc.addPage();
        y = 10;
      }
    }

    // Sales section
    doc.setFontSize(12);
    doc.text('Sales Records', 10, y);
    y += 6;
    doc.setFontSize(9);
    doc.text(
      'ID   Product   Qty   Type   Amount   Due Date   Agent',
      10,
      y
    );
    y += 4;

    sales.forEach((s) => {
      maybeAddPage();
      const amount =
        s.type === 'cash'
          ? money(s.amount)
          : money(s.creditAmount || s.amount);
      const line =
        `${s.id}  ${s.productName}  ${s.quantity}  ${s.type}  ` +
        `${amount}  ${formatDateOnly(s.dueDate) || '-'}  ${s.agentName}`;
      doc.text(line.substring(0, 110), 10, y);
      y += 4;
    });

    y += 6;
    maybeAddPage();

    // Procurement section
    doc.setFontSize(12);
    doc.text('Procurement Records', 10, y);
    y += 6;
    doc.setFontSize(9);
    doc.text(
      'Invoice   Product   Qty   Total Amount   Supplier   Manager',
      10,
      y
    );
    y += 4;

    procurement.forEach((r) => {
      maybeAddPage();
      const line =
        `${r.id}  ${r.productName}  ${r.quantity}  ${money(
          r.totalAmount
        )}  ${r.supplier}  ${r.managerName}`;
      doc.text(line.substring(0, 110), 10, y);
      y += 4;
    });

    doc.save('kgl-report.pdf');
  }

  // ------------------------------
  // Credit due date checks
  // ------------------------------

  function checkDueCreditSales() {
    const today = getTodayWithoutTime();
    const all = SalesStore.getAll().filter(
      (s) => s.type === 'credit' && s.status !== 'completed'
    );
    all.forEach((sale) => {
      if (!sale.dueDate) return;
      const due = new Date(sale.dueDate);
      if (Number.isNaN(due.getTime())) return;
      due.setHours(0, 0, 0, 0);
      if (due <= today) {
        showCreditDueAlert(sale);
      }
    });
  }

  // ------------------------------
  // Page initializers
  // ------------------------------

  function initLoginPage() {
    // Index.html is the login page
    const form = byId('loginForm');
    if (!form) return;
    const usernameInput = byId('username');
    const passwordInput = byId('password');
    let messageEl = byId('login-message');

    // If there is no message area, create one under the form
    if (!messageEl) {
      messageEl = document.createElement('p');
      messageEl.id = 'login-message';
      messageEl.style.marginTop = '8px';
      messageEl.style.color = 'red';
      form.appendChild(messageEl);
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const username = usernameInput ? usernameInput.value.trim() : '';
      const password = passwordInput ? passwordInput.value : '';

      if (!username || !password) {
        messageEl.textContent = 'Please enter your username and password.';
        return;
      }

      const current = Auth.login(username, password);
      if (!current) {
        const msg =
          `Hello ${username}, your Username or Password was Incorrect, ` +
          'Try to enter the Valid Username or Password and Try Again, we will be Glad to see you log in.';
        messageEl.textContent = msg;
        return;
      }

      // Successful login
      messageEl.textContent = '';
      redirectToPage('Dashboard.html');
    });
  }

  function initCommonLayout(currentUser) {
    renderUserInfo(currentUser);

    // Provide a global logout function so existing onclick="logout()" works
    window.logout = function () {
      if (confirm('Are you sure you want to log out?')) {
        Auth.logout();
        redirectToLogin();
      }
    };

    // Ensure userSelection(select) works for account dropdown
    window.userSelection = function (selectEl) {
      if (!selectEl) return;
      if (selectEl.value === 'logout') {
        if (confirm('Are you sure you want to log out?')) {
          Auth.logout();
          // Reset dropdown back to placeholder
          selectEl.value = '';
          redirectToLogin();
        } else {
          selectEl.value = '';
        }
      }
    };
  }

  function prefillAgentFields(currentUser) {
    if (!currentUser) return;
    // Generic fields from earlier design
    const saleAgent = byId('sale-agent');
    if (saleAgent) {
      saleAgent.value = currentUser.name;
      saleAgent.readOnly = true;
    }
    const procManager = byId('proc-manager');
    if (procManager) {
      procManager.value = currentUser.name;
      procManager.readOnly = true;
    }
    // Actual fields used in Sales.html
    const cashAgent = byId('cashAgent');
    if (cashAgent) {
      cashAgent.value = currentUser.name;
      cashAgent.readOnly = true;
    }
    const creditAgent = byId('creditAgent');
    if (creditAgent) {
      creditAgent.value = currentUser.name;
      creditAgent.readOnly = true;
    }
    // Actual field used in Procurement.html
    const managerName = byId('managerName');
    if (managerName) {
      managerName.value = currentUser.name;
      managerName.readOnly = true;
    }
  }

  function prepareNewSaleForm(currentUser) {
    // This helper is kept only for backward compatibility (older simple form).
    // For the current UI we prepare forms directly inside initSalesPage.
    prefillAgentFields(currentUser);
  }

  function initSalesPage(currentUser) {
    prefillAgentFields(currentUser);

    // Elements from Sales.html
    const recordSaleBtn = byId('recordSaleBtn');
    const saleTypeModal = byId('saleTypeModal');
    const cashSaleBtn = byId('cashSaleBtn');
    const creditSaleBtn = byId('creditSaleBtn');
    const cancelTypeBtn = byId('cancelTypeBtn');

    const cashSaleFormModal = byId('cashSaleForm');
    const creditSaleFormModal = byId('creditSaleForm');

    const cashForm = byId('cashForm');
    const creditForm = byId('creditForm');

    // Helper to show/hide modals safely
    function openModal(modal) {
      if (!modal) return;
      modal.style.display = 'flex';
    }
    function closeModal(modal) {
      if (!modal) return;
      modal.style.display = 'none';
    }

    // Record New Sale -> open type selector
    if (recordSaleBtn && saleTypeModal) {
      recordSaleBtn.addEventListener('click', () => {
        openModal(saleTypeModal);
      });
    }

    if (cancelTypeBtn && saleTypeModal) {
      cancelTypeBtn.addEventListener('click', () => {
        closeModal(saleTypeModal);
      });
    }

    // When choosing Cash / Credit we open the right form modal and prefill IDs
    if (cashSaleBtn && cashSaleFormModal) {
      cashSaleBtn.addEventListener('click', () => {
        const idInput = byId('cashSaleID');
        if (idInput) {
          idInput.value = generateId('PROD');
        }
        const dateTime = byId('cashDateTime');
        if (dateTime && !dateTime.value) {
          const now = new Date();
          const localISO = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
          dateTime.value = localISO;
        }
        prefillAgentFields(currentUser);
        closeModal(saleTypeModal);
        openModal(cashSaleFormModal);
      });
    }

    if (creditSaleBtn && creditSaleFormModal) {
      creditSaleBtn.addEventListener('click', () => {
        const idInput = byId('creditSaleID');
        if (idInput) {
          idInput.value = generateId('PROD');
        }
        const dateTime = byId('creditDateTime');
        if (dateTime && !dateTime.value) {
          const now = new Date();
          const localISO = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
          dateTime.value = localISO;
        }
        prefillAgentFields(currentUser);
        closeModal(saleTypeModal);
        openModal(creditSaleFormModal);
      });
    }

    const cashCancel = byId('cashCancel');
    if (cashCancel && cashSaleFormModal) {
      cashCancel.addEventListener('click', () => {
        closeModal(cashSaleFormModal);
      });
    }
    const creditCancel = byId('creditCancel');
    if (creditCancel && creditSaleFormModal) {
      creditCancel.addEventListener('click', () => {
        closeModal(creditSaleFormModal);
      });
    }

    // Auto-calc Amount for cash form
    const cashQty = byId('cashQuantity');
    const cashUnitPrice = byId('cashUnitPrice');
    const cashAmount = byId('cashAmount');
    function updateCashAmount() {
      if (!cashQty || !cashUnitPrice || !cashAmount) return;
      const q = Number(cashQty.value) || 0;
      const p = Number(cashUnitPrice.value) || 0;
      cashAmount.value = q * p;
    }
    if (cashQty) cashQty.addEventListener('input', updateCashAmount);
    if (cashUnitPrice) cashUnitPrice.addEventListener('input', updateCashAmount);

    // Auto-calc Amount for credit form
    const creditQty = byId('creditQuantity');
    const creditUnitPrice = byId('creditUnitPrice');
    const creditAmount = byId('creditAmount');
    function updateCreditAmount() {
      if (!creditQty || !creditUnitPrice || !creditAmount) return;
      const q = Number(creditQty.value) || 0;
      const p = Number(creditUnitPrice.value) || 0;
      creditAmount.value = q * p;
    }
    if (creditQty) creditQty.addEventListener('input', updateCreditAmount);
    if (creditUnitPrice) creditUnitPrice.addEventListener('input', updateCreditAmount);

    // Submit handlers
    if (cashForm) {
      cashForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const idInput = byId('cashSaleID');
        const productNameInput = byId('cashProductName');
        const qtyInput = byId('cashQuantity');
        const amountInput = byId('cashAmount');

        const record = {
          id: idInput ? idInput.value : generateId('PROD'),
          type: 'cash',
          productName: productNameInput ? productNameInput.value : '',
          quantity: qtyInput ? qtyInput.value : '',
          amount: amountInput ? amountInput.value : '',
          agentName: currentUser ? currentUser.name : ''
        };

        if (!record.productName || !record.quantity || !record.amount) {
          alert('Please fill required fields for cash sale.');
          return;
        }

        const savedSale = SalesStore.addSale(record, currentUser);
        alert('Cash sale recorded.');
        closeModal(cashSaleFormModal);
        renderSalesOnSalesPage();
        generateReceipt(savedSale);
      });
    }

    if (creditForm) {
      creditForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const idInput = byId('creditSaleID');
        const productNameInput = byId('creditProductName');
        const qtyInput = byId('creditQuantity');
        const amountInput = byId('creditAmount');
        const dateTimeInput = byId('creditDateTime');
        const customerNameInput = byId('creditCustomerName');
        const customerPhoneInput = byId('creditCustomerPhone');
        const customerEmailInput = byId('creditCustomerEmail');

        const record = {
          id: idInput ? idInput.value : generateId('PROD'),
          type: 'credit',
          productName: productNameInput ? productNameInput.value : '',
          quantity: qtyInput ? qtyInput.value : '',
          creditAmount: amountInput ? amountInput.value : '',
          // Use date part as Due Date
          dueDate: dateTimeInput ? dateTimeInput.value : '',
          customerName: customerNameInput ? customerNameInput.value : '',
          customerPhone: customerPhoneInput ? customerPhoneInput.value : '',
          customerEmail: customerEmailInput ? customerEmailInput.value : '',
          agentName: currentUser ? currentUser.name : ''
        };

        if (
          !record.productName ||
          !record.quantity ||
          !record.creditAmount ||
          !record.dueDate
        ) {
          alert('Please fill required fields for credit sale.');
          return;
        }

        const savedSale = SalesStore.addSale(record, currentUser);
        alert('Credit sale recorded.');
        closeModal(creditSaleFormModal);
        renderSalesOnSalesPage();
        generateReceipt(savedSale);
      });
    }

    // Initial render of existing records
    renderSalesOnSalesPage();
    // Show due alerts on this page as well
    checkDueCreditSales();
  }

  function prepareNewProcurementForm(currentUser) {
    // Current Procurement.html uses a modal form; we clear and prepare fields there.
    prefillAgentFields(currentUser);

    const invoiceInput = byId('invoiceNumber');
    if (invoiceInput) {
      invoiceInput.value = generateId('INV');
      invoiceInput.readOnly = true;
    }

    const productNameInput = byId('productName');
    const qtyInput = byId('quantity');
    const totalAmountInput = byId('totalAmount');
    const supplierInput = byId('supplierName');
    const unitPriceInput = byId('unitPrice');

    if (productNameInput) productNameInput.value = '';
    if (qtyInput) qtyInput.value = '';
    if (unitPriceInput) unitPriceInput.value = '';
    if (totalAmountInput) totalAmountInput.value = '';
    if (supplierInput) supplierInput.value = '';
  }

  function initProcurementPage(currentUser) {
    prefillAgentFields(currentUser);
    prepareNewProcurementForm(currentUser);

    const addProcBtn = byId('addProcBtn');
    const procModal = byId('procModal');
    const procCancel = byId('procCancel');
    const form = byId('procForm');

    function openModal(modal) {
      if (!modal) return;
      modal.style.display = 'flex';
    }
    function closeModal(modal) {
      if (!modal) return;
      modal.style.display = 'none';
    }

    if (addProcBtn && procModal) {
      addProcBtn.addEventListener('click', () => {
        prepareNewProcurementForm(currentUser);
        openModal(procModal);
      });
    }

    if (procCancel && procModal) {
      procCancel.addEventListener('click', () => {
        closeModal(procModal);
      });
    }

    // Auto calculate total amount
    const qtyInput = byId('quantity');
    const unitPriceInput = byId('unitPrice');
    const totalAmountInput = byId('totalAmount');
    function updateTotalAmount() {
      if (!qtyInput || !unitPriceInput || !totalAmountInput) return;
      const q = Number(qtyInput.value) || 0;
      const p = Number(unitPriceInput.value) || 0;
      totalAmountInput.value = q * p;
    }
    if (qtyInput) qtyInput.addEventListener('input', updateTotalAmount);
    if (unitPriceInput) unitPriceInput.addEventListener('input', updateTotalAmount);

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();

        const invoiceInput = byId('invoiceNumber');
        const productNameInput = byId('productName');
        const qty = byId('quantity');
        const total = byId('totalAmount');
        const supplierInput = byId('supplierName');

        const record = {
          id: invoiceInput ? invoiceInput.value : generateId('INV'),
          productName: productNameInput ? productNameInput.value : '',
          quantity: qty ? qty.value : '',
          totalAmount: total ? total.value : '',
          supplier: supplierInput ? supplierInput.value : '',
          managerName: currentUser ? currentUser.name : ''
        };

        if (!record.productName || !record.quantity || !record.totalAmount) {
          alert('Please fill Product, Quantity and Total Amount.');
          return;
        }

        ProcurementStore.addRecord(record, currentUser);
        alert('Procurement record saved.');
        closeModal(procModal);
        renderProcurementOnProcurementPage();
      });
    }

    renderProcurementOnProcurementPage();
  }

  function initDashboardPage(currentUser) {
    // In current Dashboard.html there are only links in the sidebar,
    // so we just render data here.
    renderSalesOnDashboard(currentUser);
    renderProcurementOnDashboard(currentUser);
    checkDueCreditSales();
  }

  function initReportsPage(currentUser) {
    renderReportsPageSummary();
    renderSessionLogsOnReports();

    // Match Reports.html download button id
    const downloadBtn = byId('downloadPDF');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', () => {
        if (currentUser && currentUser.role === ROLES.DIRECTOR) {
          downloadPdfReport();
          if (currentUser.sessionId) {
            SessionLogs.addActivity(
              currentUser.sessionId,
              'Downloaded PDF report'
            );
          }
        } else {
          alert('Only the Director can download the PDF report.');
        }
      });
    }
  }

  // ------------------------------
  // Navigation helpers
  // ------------------------------

  function detectPage() {
    const path = (window.location.pathname || '').toLowerCase();
    // Treat Index.html (or site root) as the login page
    if (path.endsWith('/') || path.includes('index')) return PAGES.LOGIN;
    if (path.includes('login')) return PAGES.LOGIN;
    if (path.includes('dashboard')) return PAGES.DASHBOARD;
    if (path.includes('sales')) return PAGES.SALES;
    if (path.includes('procurement')) return PAGES.PROCUREMENT;
    if (path.includes('reports')) return PAGES.REPORTS;
    // Fallback: treat as dashboard (protected)
    return PAGES.DASHBOARD;
  }

  function redirectToPage(pageFileName) {
    window.location.href = pageFileName;
  }

  function redirectToLogin() {
    // Index.html is the login page for this project
    redirectToPage('Index.html');
  }

  // ------------------------------
  // App bootstrap
  // ------------------------------

  const App = {
    init() {
      Auth.seedDefaultUsers();

      const page = detectPage();

      if (page === PAGES.LOGIN) {
        // Login page does not require existing session
        initLoginPage();
        return;
      }

      const currentUser = Auth.requireLoginForPage(page);
      if (!currentUser) return;

      initCommonLayout(currentUser);

      switch (page) {
        case PAGES.DASHBOARD:
          initDashboardPage(currentUser);
          break;
        case PAGES.SALES:
          initSalesPage(currentUser);
          break;
        case PAGES.PROCUREMENT:
          initProcurementPage(currentUser);
          break;
        case PAGES.REPORTS:
          initReportsPage(currentUser);
          break;
        default:
          break;
      }
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    App.init();
  });

  // Expose app for debugging if needed
  window.KGLApp = App;
})();

