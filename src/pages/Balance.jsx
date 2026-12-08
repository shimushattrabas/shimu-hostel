
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wallet,
  ArrowDownLeft,
  CalendarDays,
  ChevronDown,
  Utensils,
  Home,
  Zap,
  Wifi,
  Users,
  TrendingUp,
  CheckCircle2
} from "lucide-react";

import styles from "../css/Balance.module.css";

const deposits = [
  {
    id: 1,
    date: "08 December 2026",
    amount: 2500,
    type: "Meal Balance",
    description: "Meal account deposit",
    details: [
      { name: "Meal balance added", amount: 2500 }
    ]
  },
  {
    id: 2,
    date: "03 December 2026",
    amount: 1800,
    type: "Monthly Advance",
    description: "Prepaid expenses",
    details: [
      { name: "House rent", amount: 1200 },
      { name: "Electricity bill", amount: 400 },
      { name: "WiFi bill", amount: 200 }
    ]
  },
  {
    id: 3,
    date: "01 December 2026",
    amount: 1200,
    type: "Meal Balance",
    description: "Meal account deposit",
    details: [
      { name: "Meal balance added", amount: 1200 }
    ]
  }
];

const unpaidBalances = [
  {
    id: "dec",
    month: "December 2026",
    label: "Current Month",
    amount: 650,
    manager: "বর্তমান ম্যানেজারের নাম",
    details: [
      { name: "খালার বিল", amount: 500, icon: Users },
      { name: "এই মাসের Meal ঘাটতি", amount: 150, icon: Utensils }
    ],
    carryForward: {
      previous: 200,
      deposits: 2500,
      expense: 2650,
      currentDeficit: 150,
      totalDeficit: 350
    }
  },
  {
    id: "nov",
    month: "November 2026",
    label: "Previous Month",
    amount: 600,
    manager: "পূর্ববর্তী ম্যানেজারের নাম",
    details: [
      { name: "খালার বিল", amount: 400, icon: Users },
      { name: "Meal ঘাটতি", amount: 200, icon: Utensils }
    ]
  }
];

const monthlyExpenses = [
  { month: "Jul", amount: 11200, height: 68 },
  { month: "Aug", amount: 12400, height: 76 },
  { month: "Sep", amount: 10500, height: 64 },
  { month: "Oct", amount: 13100, height: 90 },
  { month: "Nov", amount: 11800, height: 73 },
  { month: "Dec", amount: 9400, height: 58 }
];

const pastSettlements = [
  { month: "October 2026", amount: 0, status: "Paid" },
  { month: "September 2026", amount: 0, status: "Paid" },
  { month: "August 2026", amount: 0, status: "Paid" },
  { month: "July 2026", amount: 0, status: "Paid" }
];

const formatMoney = (amount) =>
  `৳ ${amount.toLocaleString("en-BD")}`;

function Balance() {
  const [expandedDeposit, setExpandedDeposit] = useState(null);
  const [expandedBalance, setExpandedBalance] = useState(null);
  const [showPastMonths, setShowPastMonths] = useState(false);

  const totalDeposit = deposits.reduce(
    (total, item) => total + item.amount,
    0
  );

  return (
    <div className={styles.balancePage}>

      {/* Deposit Overview */}
      <motion.section
        className={styles.depositOverview}
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className={styles.overviewTop}>
          <div>
            <span className={styles.eyebrow}>
              YOUR DEPOSITS
            </span>
            <h2>Total Deposit</h2>
          </div>

          <div className={styles.overviewIcon}>
            <Wallet size={25} />
          </div>
        </div>

        <h1>{formatMoney(totalDeposit)}</h1>

        <div className={styles.overviewFooter}>
          <span>
            <ArrowDownLeft size={15} />
            {deposits.length} Deposits
          </span>
          <span>December 2026</span>
        </div>
      </motion.section>

      {/* Deposit History */}
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>
              TRANSACTION HISTORY
            </span>
            <h2>Deposit History</h2>
          </div>
          <span className={styles.countBadge}>
            {deposits.length} Records
          </span>
        </div>

        <div className={styles.depositList}>
          {deposits.map((deposit) => {
            const isOpen = expandedDeposit === deposit.id;

            return (
              <motion.div
                layout
                key={deposit.id}
                className={`${styles.depositCard} ${
                  isOpen ? styles.expanded : ""
                }`}
              >
                <button
                  className={styles.depositButton}
                  onClick={() =>
                    setExpandedDeposit(isOpen ? null : deposit.id)
                  }
                  aria-expanded={isOpen}
                >
                  <div className={styles.depositIcon}>
                    <ArrowDownLeft size={20} />
                  </div>

                  <div className={styles.depositInfo}>
                    <strong>{formatMoney(deposit.amount)}</strong>
                    <span>{deposit.date}</span>
                  </div>

                  <div className={styles.depositRight}>
                    <span>{deposit.type}</span>
                    <ChevronDown
                      size={18}
                      className={isOpen ? styles.rotated : ""}
                    />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      className={styles.depositDetails}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                    >
                      <p>{deposit.description}</p>

                      {deposit.details.map((item, index) => (
                        <div
                          className={styles.detailRow}
                          key={index}
                        >
                          <span>{item.name}</span>
                          <strong>{formatMoney(item.amount)}</strong>
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Unpaid Balance */}
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>
              PAYMENT REQUIRED
            </span>
            <h2>Unpaid Balance</h2>
            <p>Current and previous month dues</p>
          </div>
          <div className={styles.pendingIcon}>
            <Wallet size={21} />
          </div>
        </div>

        <div className={styles.balanceList}>
          {unpaidBalances.map((balance) => {
            const isOpen = expandedBalance === balance.id;

            return (
              <motion.div
                layout
                key={balance.id}
                className={`${styles.balanceCard} ${
                  isOpen ? styles.balanceExpanded : ""
                }`}
              >
                <button
                  className={styles.balanceButton}
                  onClick={() =>
                    setExpandedBalance(isOpen ? null : balance.id)
                  }
                  aria-expanded={isOpen}
                >
                  <div className={styles.balanceCardTop}>
                    <span className={styles.monthName}>
                      <CalendarDays size={15} />
                      {balance.month}
                    </span>

                    <span
                      className={
                        balance.id === "dec"
                          ? styles.currentBadge
                          : styles.previousBadge
                      }
                    >
                      {balance.label}
                    </span>
                  </div>

                  <div className={styles.balanceCardBottom}>
                    <div>
                      <strong>{formatMoney(balance.amount)}</strong>
                      <span>
                        Pay to: {balance.manager}
                      </span>
                    </div>

                    <div className={styles.expandIcon}>
                      <ChevronDown
                        size={20}
                        className={isOpen ? styles.rotated : ""}
                      />
                    </div>
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      className={styles.balanceDetails}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                    >
                      <div className={styles.breakdownTitle}>
                        <span>PAYMENT BREAKDOWN</span>
                        <strong>{balance.month}</strong>
                      </div>

                      {balance.details.map((item, index) => {
                        const Icon = item.icon;

                        return (
                          <div
                            className={styles.breakdownRow}
                            key={index}
                          >
                            <span>
                              <Icon size={17} />
                              {item.name}
                            </span>
                            <strong>{formatMoney(item.amount)}</strong>
                          </div>
                        );
                      })}

                      {balance.carryForward && (
                        <div className={styles.mealCarry}>
                          <div className={styles.carryHeading}>
                            <Utensils size={18} />
                            <strong>Meal Balance Summary</strong>
                          </div>

                          <div className={styles.breakdownRow}>
                            <span>Previous month deficit</span>
                            <strong>
                              {formatMoney(balance.carryForward.previous)}
                            </strong>
                          </div>

                          <div className={styles.breakdownRow}>
                            <span>This month's deposits</span>
                            <strong>
                              +{formatMoney(balance.carryForward.deposits)}
                            </strong>
                          </div>

                          <div className={styles.breakdownRow}>
                            <span>This month's meal expense</span>
                            <strong>
                              −{formatMoney(balance.carryForward.expense)}
                            </strong>
                          </div>

                          <div className={styles.carryResult}>
                            <span>This month's new deficit</span>
                            <strong>
                              {formatMoney(
                                balance.carryForward.currentDeficit
                              )}
                            </strong>
                          </div>

                          <p>
                            Total meal deficit carried forward:
                            {" "}
                            <strong>
                              {formatMoney(
                                balance.carryForward.totalDeficit
                              )}
                            </strong>
                          </p>
                        </div>
                      )}

                      <div className={styles.prepaidInfo}>
                        <span>
                          <CheckCircle2 size={16} />
                          Prepaid expenses
                        </span>

                        <p>
                          House rent, electricity and WiFi are
                          recorded as prepaid expenses.
                        </p>
                      </div>

                      <div className={styles.totalDue}>
                        <span>Total payable to this manager</span>
                        <strong>{formatMoney(balance.amount)}</strong>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Monthly Expense Chart */}
      <section className={styles.expenseSection}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>
              SPENDING OVERVIEW
            </span>
            <h2>Monthly Expense</h2>
            <p>Compare your monthly expenses</p>
          </div>

          <div className={styles.chartIcon}>
            <TrendingUp size={21} />
          </div>
        </div>

        <div className={styles.chart}>
          <div className={styles.chartBars}>
            {monthlyExpenses.map((item) => (
              <div className={styles.chartColumn} key={item.month}>
                <span className={styles.barAmount}>
                  {(item.amount / 1000).toFixed(1)}k
                </span>

                <div className={styles.barTrack}>
                  <motion.div
                    className={`${styles.bar} ${
                      item.month === "Dec" ? styles.currentBar : ""
                    }`}
                    initial={{ height: 0 }}
                    animate={{ height: `${item.height}%` }}
                    transition={{ duration: 0.7 }}
                  />
                </div>

                <span
                  className={
                    item.month === "Dec"
                      ? styles.currentMonth
                      : styles.monthLabel
                  }
                >
                  {item.month}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.chartFooter}>
          <span>Monthly total expense</span>
          <span>July – December</span>
        </div>
      </section>

      {/* Past Months */}
      <section className={styles.pastSection}>
        <button
          className={styles.pastButton}
          onClick={() => setShowPastMonths(!showPastMonths)}
          aria-expanded={showPastMonths}
        >
          <div>
            <div className={styles.pastIcon}>
              <CalendarDays size={21} />
            </div>
            <div>
              <strong>View Past Months</strong>
              <span>See previous settlement history</span>
            </div>
          </div>

          <ChevronDown
            size={20}
            className={showPastMonths ? styles.rotated : ""}
          />
        </button>

        <AnimatePresence initial={false}>
          {showPastMonths && (
            <motion.div
              className={styles.pastList}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
            >
              {pastSettlements.map((item) => (
                <div className={styles.pastRow} key={item.month}>
                  <div>
                    <strong>{item.month}</strong>
                    <span>{item.status}</span>
                  </div>
                  <CheckCircle2 size={19} />
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <div className={styles.bottomSpace}></div>
    </div>
  );
}

export default Balance;
