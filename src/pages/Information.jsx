
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarDays,
  ShoppingBasket,
  Leaf,
  Package,
  Fish,
  Truck,
  ChevronDown,
  TrendingUp,
  CheckCircle2,
  Clock3,
  Utensils,
  Wheat,
  Users,
  Calculator,
  Info,
} from "lucide-react";
import styles from "../css/Information.module.css";

const mealRecords = {
  1: { meal: 2, rice: 2 },
  2: { meal: 3, rice: 2 },
  3: { meal: 3, rice: 3 },
  4: { meal: 2, rice: 2 },
  5: { meal: 3, rice: 3 },
  6: { meal: 2, rice: 2 },
  7: { meal: 3, rice: 3 },
  8: { meal: 2, rice: 2 },
  9: { meal: 3, rice: 3 },
  10: { meal: 2, rice: 2 },
  11: { meal: 3, rice: 3 },
  12: { meal: 2, rice: 2 },
  13: { meal: 3, rice: 3 },
  14: { meal: 2, rice: 2 },
  15: { meal: 3, rice: 3 },
  16: { meal: 2, rice: 2 },
  17: { meal: 3, rice: 3 },
  18: { meal: 2, rice: 2 },
  19: { meal: 3, rice: 3 },
  20: { meal: 2, rice: 2 },
  21: { meal: 3, rice: 3 },
  22: { meal: 2, rice: 2 },
  23: { meal: 3, rice: 3 },
  24: { meal: 2, rice: 2 },
  25: { meal: 3, rice: 3 },
  26: { meal: 2, rice: 2 },
  27: { meal: 3, rice: 3 },
  28: { meal: 2, rice: 2 },
  29: { meal: 3, rice: 3 },
  30: { meal: 2, rice: 2 },
  31: { meal: 3, rice: 3 },
};

const marketRecords = [
  {
    id: 1,
    date: "08 December",
    status: "আজকের বাজার",
    duration: "৫ দিন চলার সম্ভাবনা",
    listReady: true,
    categories: [
      {
        title: "কাঁচা বাজার",
        icon: Leaf,
        items: ["আলু — ৫ কেজি", "পেঁয়াজ — ৩ কেজি", "টমেটো — ২ কেজি", "কাঁচামরিচ — ৫০০ গ্রাম"],
      },
      {
        title: "মুদি বাজার",
        icon: Package,
        items: ["সয়াবিন তেল — ৩ লিটার", "ডাল — ২ কেজি", "লবণ — ১ কেজি", "হলুদ ও মরিচের গুঁড়া"],
      },
      {
        title: "মাছ ও মাংস",
        icon: Fish,
        items: ["রুই মাছ — ৩ কেজি", "মুরগি — ৪ কেজি"],
      },
      {
        title: "অন্যান্য",
        icon: Truck,
        items: ["ভ্যান ভাড়া", "বাজারের ব্যাগ"],
      },
    ],
  },
  {
    id: 2,
    date: "13 December",
    status: "পরবর্তী বাজার",
    duration: "ম্যানেজারের পরিকল্পনা অনুযায়ী",
    listReady: false,
    categories: [],
  },
  {
    id: 3,
    date: "18 December",
    status: "পরবর্তী বাজার",
    duration: "ম্যানেজারের পরিকল্পনা অনুযায়ী",
    listReady: false,
    categories: [],
  },
];

const formatMoney = (amount) =>
  `৳ ${amount.toLocaleString("en-BD")}`;

function Information() {
  const [selectedDay, setSelectedDay] = useState(8);
  const [selectedMarket, setSelectedMarket] = useState(1);

  const currentMonth = "December 2026";
  const daysInMonth = 31;
  const firstDayOffset = 2; // December 1, 2026 is Tuesday

  const totalMeals = 62;
  const totalRice = 49;
  const guestMeals = 4;

  const currentMealRate = 54;
  const previousMealRate = 52;
  const isFinalRate = false;

  const minimumMeals = 75;
  const billableMeals = Math.max(totalMeals, minimumMeals);
  const regularMealCost = billableMeals * currentMealRate;
  const guestMealCost = guestMeals * currentMealRate;
  const estimatedTotal = regularMealCost + guestMealCost;

  const activeMarket = marketRecords.find(
    (market) => market.id === selectedMarket
  );

  return (
    <div className={styles.informationPage}>
      {/* Meal Calendar */}
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>YOUR DAILY ACTIVITY</span>
            <h2>Meal Calendar</h2>
            <p>{currentMonth}</p>
          </div>
          <div className={styles.headingIcon}>
            <CalendarDays size={23} />
          </div>
        </div>

        <div className={styles.calendarCard}>
          <div className={styles.weekDays}>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className={styles.calendarGrid}>
            {Array.from({ length: firstDayOffset }).map((_, index) => (
              <div key={`empty-${index}`} />
            ))}

            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const record = mealRecords[day];
              const isSelected = selectedDay === day;
              const isToday = day === 8;

              return (
                <motion.button
                  key={day}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setSelectedDay(day)}
                  className={`${styles.dayCard} ${
                    isSelected ? styles.selectedDay : ""
                  } ${isToday ? styles.today : ""}`}
                >
                  <span className={styles.dayNumber}>{day}</span>
                  <span className={styles.dayMeal}>
                    <Utensils size={11} />
                    {record.meal}
                  </span>
                  <span className={styles.dayRice}>
                    <Wheat size={11} />
                    {record.rice}
                  </span>
                </motion.button>
              );
            })}
          </div>

          <div className={styles.calendarLegend}>
            <span><i className={styles.mealDot} /> Meal</span>
            <span><i className={styles.riceDot} /> Rice</span>
            <span className={styles.legendHint}>তারিখে ক্লিক করে বিস্তারিত দেখুন</span>
          </div>
        </div>

        <div className={styles.selectedDayInfo}>
          <div>
            <span className={styles.selectedDateLabel}>SELECTED DATE</span>
            <strong>{selectedDay} December 2026</strong>
          </div>
          <div className={styles.selectedStats}>
            <span>Meal <b>{mealRecords[selectedDay].meal}</b></span>
            <span>Rice <b>{mealRecords[selectedDay].rice}</b></span>
          </div>
        </div>
      </section>

      {/* Market Schedule */}
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>HOSTEL MARKET</span>
            <h2>Market Schedule</h2>
            <p>বাজারের তারিখ ও প্রয়োজনীয় তালিকা</p>
          </div>
          <div className={styles.headingIcon}>
            <ShoppingBasket size={23} />
          </div>
        </div>

        <div className={styles.marketList}>
          {marketRecords.map((market) => {
            const isOpen = selectedMarket === market.id;

            return (
              <motion.div
                layout
                key={market.id}
                className={`${styles.marketCard} ${
                  isOpen ? styles.marketOpen : ""
                }`}
              >
                <button
                  type="button"
                  className={styles.marketHeader}
                  onClick={() =>
                    setSelectedMarket(isOpen ? null : market.id)
                  }
                >
                  <div className={styles.marketDateIcon}>
                    <CalendarDays size={22} />
                  </div>

                  <div className={styles.marketDateInfo}>
                    <span>{market.status}</span>
                    <strong>{market.date}</strong>
                    <small>{market.duration}</small>
                  </div>

                  <div className={styles.marketExpand}>
                    <ChevronDown
                      size={20}
                      className={isOpen ? styles.chevronOpen : ""}
                    />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      className={styles.marketDetails}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                    >
                      {market.listReady ? (
                        <div className={styles.shoppingCategories}>
                          {market.categories.map((category) => {
                            const CategoryIcon = category.icon;

                            return (
                              <div
                                className={styles.categoryCard}
                                key={category.title}
                              >
                                <div className={styles.categoryHeading}>
                                  <CategoryIcon size={18} />
                                  <strong>{category.title}</strong>
                                </div>
                                <ul>
                                  {category.items.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className={styles.emptyMarket}>
                          <ShoppingBasket size={27} />
                          <strong>বাজারের তালিকা এখনো তৈরি হয়নি</strong>
                          <p>
                            ম্যানেজার তালিকা তৈরি করলে এখানে প্রয়োজনীয়
                            জিনিসগুলোর বিবরণ দেখা যাবে।
                          </p>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Meal Rate */}
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>MONTHLY CALCULATION</span>
            <h2>Meal Rate</h2>
            <p>বাজারের হিসাব অনুযায়ী মিল রেট</p>
          </div>
          <div className={styles.headingIcon}>
            <TrendingUp size={23} />
          </div>
        </div>

        <div className={styles.rateCard}>
          <div className={styles.rateTop}>
            <div>
              <span className={styles.rateLabel}>
                {isFinalRate ? "FINAL MEAL RATE" : "CURRENT ESTIMATED RATE"}
              </span>
              <div className={styles.rateValue}>
                ৳{currentMealRate.toFixed(2)}
                <small> / meal</small>
              </div>
            </div>
            <div className={styles.rateStatus}>
              {isFinalRate ? (
                <><CheckCircle2 size={16} /> Final</>
              ) : (
                <><Clock3 size={16} /> Estimated</>
              )}
            </div>
          </div>

          <div className={styles.rateComparison}>
            <span>আগের হিসাব</span>
            <strong>৳{previousMealRate.toFixed(2)}</strong>
            <span className={styles.rateChange}>
              +৳{(currentMealRate - previousMealRate).toFixed(2)}
            </span>
          </div>

          <div className={styles.rateProgress}>
            <div>
              <span>বাজার সম্পন্ন হয়েছে</span>
              <strong>৩ বার</strong>
            </div>
            <div>
              <span>সর্বশেষ বাজারের সম্ভাব্য স্থায়িত্ব</span>
              <strong>৫ দিন</strong>
            </div>
          </div>

          <div className={styles.rateFormula}>
            <Info size={16} />
            <p>
              মোট বাজার খরচ ÷ মোট মিল = মিল রেট। নতুন বাজারের হিসাব
              যোগ হলে সম্ভাব্য রেট পরিবর্তিত হতে পারে। মাস শেষে চূড়ান্ত
              রেট নির্ধারণ করা হবে।
            </p>
          </div>
        </div>
      </section>

      {/* Estimated Cost */}
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>YOUR MONTHLY COST</span>
            <h2>Estimated Meal Cost</h2>
            <p>এই মাসে আপনার সম্ভাব্য মিল খরচ</p>
          </div>
          <div className={styles.headingIcon}>
            <Calculator size={23} />
          </div>
        </div>

        <div className={styles.costCard}>
          <div className={styles.costSummary}>
            <span>সম্ভাব্য মোট খরচ</span>
            <strong>{formatMoney(estimatedTotal)}</strong>
            <small>বর্তমান আনুমানিক মিল রেট অনুযায়ী</small>
          </div>

          <div className={styles.costBreakdown}>
            <div className={styles.costRow}>
              <div>
                <Utensils size={17} />
                <span>নিজের মিল</span>
              </div>
              <strong>{totalMeals} টি</strong>
            </div>

            <div className={styles.costRow}>
              <div>
                <Users size={17} />
                <span>ন্যূনতম হিসাবযোগ্য মিল</span>
              </div>
              <strong>{billableMeals} টি</strong>
            </div>

            <div className={styles.costRow}>
              <div>
                <TrendingUp size={17} />
                <span>সাধারণ মিলের খরচ</span>
              </div>
              <strong>{formatMoney(regularMealCost)}</strong>
            </div>

            <div className={styles.costRow}>
              <div>
                <Users size={17} />
                <span>গেস্ট মিল ({guestMeals} টি)</span>
              </div>
              <strong>{formatMoney(guestMealCost)}</strong>
            </div>
          </div>

          <div className={styles.minimumNotice}>
            <Info size={17} />
            <p>
              আপনার নিজের মিল ৭৫টির কম হলেও ৭৫ মিলের টাকা দিতে হবে।
              গেস্ট মিল এই ৭৫টির মধ্যে গণনা করা হয় না এবং আলাদাভাবে
              হিসাব করা হয়।
            </p>
          </div>
        </div>
      </section>

      <div className={styles.bottomSpace} />
    </div>
  );
}

export default Information;
