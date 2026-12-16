
/* ==========================================================
   SAQR LAB - Application Logic (v2)
   - Web client for the Saqr Lab server API (server + PostgreSQL)
   - Users: 1 admin + 1 accountant + 5 lab technicians
   - Structured test catalog with parameters & reference ranges
   ========================================================== */

(function () {
  'use strict';

  // -------------------- CONSTANTS --------------------
  const REMEMBER_KEY = 'saqr_lab_remember_v2';
  const API_BASE = '';

  // -------------------- TEST CATALOG --------------------
  // Reference ranges are common adult general ranges (may vary by lab/method).
  // Each test: { code, name, group, price, sampleType, tat, parameters: [ ... ] }
  // parameter: { key, name, unit, ref, low, high, lowF, highF, type('number'|'text'|'select'), options }
  const TEST_CATALOG = [
    {
      code: 'CBC', name: 'صورة دم كاملة (CBC)', group: 'هيماتولوجي', price: 180, sampleType: 'دم كامل (EDTA)', tat: '60 دقيقة',
      parameters: [
        { key:'hb',   name:'الهيموجلوبين (Hemoglobin)',        unit:'g/dL',     ref:'ذ: 13 - 17 / أ: 12 - 15', low:13, high:17, lowF:12, highF:15, type:'number' },
        { key:'rbc',  name:'عدد كريات الدم الحمراء (RBC)',     unit:'10^6/µL',  ref:'ذ: 4.5 - 5.9 / أ: 4.1 - 5.1', low:4.5, high:5.9, lowF:4.1, highF:5.1, type:'number', step:'0.01' },
        { key:'hct',  name:'الهيماتوكريت (HCT)',               unit:'%',        ref:'ذ: 41 - 53 / أ: 36 - 46', low:41, high:53, lowF:36, highF:46, type:'number', step:'0.1' },
        { key:'mcv',  name:'متوسط حجم الكرية (MCV)',           unit:'fL',       ref:'80 - 100', low:80, high:100, type:'number', step:'0.1' },
        { key:'mch',  name:'متوسط هيموجلوبين الكرية (MCH)',    unit:'pg',       ref:'27 - 32', low:27, high:32, type:'number', step:'0.1' },
        { key:'mchc', name:'تركيز هيموجلوبين الكرية (MCHC)',   unit:'g/dL',     ref:'32 - 36', low:32, high:36, type:'number', step:'0.1' },
        { key:'plt',  name:'الصفائح الدموية (Platelets)',      unit:'10^3/µL',  ref:'150 - 450', low:150, high:450, type:'number' },
        { key:'wbc',  name:'عدد كريات الدم البيضاء (WBC)',     unit:'10^3/µL',  ref:'4.0 - 11.0', low:4, high:11, type:'number', step:'0.1' },
        { key:'neut', name:'العدلات (Neutrophils)',            unit:'%',        ref:'40 - 70', low:40, high:70, type:'number', step:'0.1' },
        { key:'lymph',name:'الليمفاويات (Lymphocytes)',        unit:'%',        ref:'20 - 40', low:20, high:40, type:'number', step:'0.1' },
        { key:'mono', name:'المونوسايت (Monocytes)',           unit:'%',        ref:'2 - 8', low:2, high:8, type:'number', step:'0.1' },
        { key:'eos',  name:'الإيزينوفيل (Eosinophils)',        unit:'%',        ref:'1 - 4', low:1, high:4, type:'number', step:'0.1' },
        { key:'baso', name:'البازوفيل (Basophils)',            unit:'%',        ref:'0 - 1', low:0, high:1, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'FBS', name: 'سكر صائم (Fasting Blood Sugar)', group: 'كيمياء الدم', price: 60, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'fbs', name:'جلوكوز صائم (FBS)', unit:'mg/dL', ref:'70 - 99 (طبيعي)', low:70, high:99, type:'number' }
      ]
    },
    {
      code: 'PPBS', name: 'سكر بعد الأكل بساعتين (PPBS)', group: 'كيمياء الدم', price: 60, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'ppbs', name:'جلوكوز بعد الأكل (2h PP)', unit:'mg/dL', ref:'أقل من 140', low:null, high:140, type:'number' }
      ]
    },
    {
      code: 'RBS', name: 'سكر عشوائي (Random Blood Sugar)', group: 'كيمياء الدم', price: 60, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'rbs', name:'جلوكوز عشوائي (RBS)', unit:'mg/dL', ref:'70 - 140', low:70, high:140, type:'number' }
      ]
    },
    {
      code: 'HBA1C', name: 'السكر التراكمي (HbA1c)', group: 'كيمياء الدم', price: 220, sampleType: 'دم كامل (EDTA)', tat: '120 دقيقة',
      parameters: [
        { key:'hba1c', name:'HbA1c', unit:'%', ref:'4.0 - 5.6 (طبيعي)', low:4.0, high:5.6, type:'number', step:'0.1' },
        { key:'eag',   name:'متوسط الجلوكوز التقديري (eAG)', unit:'mg/dL', ref:'—', type:'number' }
      ]
    },
    {
      code: 'LIPID', name: 'دهون الدم الكاملة (Lipid Profile)', group: 'كيمياء الدم', price: 420, sampleType: 'سيرم (صائم 12 س)', tat: '3 ساعات',
      parameters: [
        { key:'chol',  name:'الكوليسترول الكلي (Total Cholesterol)', unit:'mg/dL', ref:'مرغوب: أقل من 200', low:null, high:200, type:'number' },
        { key:'tg',    name:'الدهون الثلاثية (Triglycerides)',        unit:'mg/dL', ref:'مرغوب: أقل من 150', low:null, high:150, type:'number' },
        { key:'hdl',   name:'الكوليسترول النافع (HDL)',               unit:'mg/dL', ref:'أكثر من 40 (ذ) / 50 (أ)', low:40, high:null, lowF:50, highF:null, type:'number' },
        { key:'ldl',   name:'الكوليسترول الضار (LDL)',                unit:'mg/dL', ref:'مرغوب: أقل من 100', low:null, high:100, type:'number' },
        { key:'vldl',  name:'VLDL',                                    unit:'mg/dL', ref:'5 - 40', low:5, high:40, type:'number', step:'0.1' },
        { key:'risk',  name:'نسبة الخطورة (Chol/HDL)',                 unit:'Ratio', ref:'أقل من 5', low:null, high:5, type:'number', step:'0.1' }
      ]
    },

    {
      code: 'LFT', name: 'وظائف الكبد (Liver Function Tests)', group: 'كيمياء الدم', price: 350, sampleType: 'سيرم', tat: '3 ساعات',
      parameters: [
        { key:'alt',   name:'ALT (SGPT)',            unit:'U/L',   ref:'حتى 41', low:null, high:41, type:'number' },
        { key:'ast',   name:'AST (SGOT)',            unit:'U/L',   ref:'حتى 40', low:null, high:40, type:'number' },
        { key:'alp',   name:'ALP (الفوسفاتاز القلوي)', unit:'U/L', ref:'40 - 129', low:40, high:129, type:'number' },
        { key:'ggt',   name:'GGT',                   unit:'U/L',   ref:'ذ: حتى 60 / أ: حتى 40', low:null, high:60, highF:40, type:'number' },
        { key:'tbili', name:'البيليروبين الكلي (Total Bilirubin)', unit:'mg/dL', ref:'0.1 - 1.2', low:0.1, high:1.2, type:'number', step:'0.1' },
        { key:'dbili', name:'البيليروبين المباشر (Direct)',        unit:'mg/dL', ref:'0.0 - 0.3', low:0, high:0.3, type:'number', step:'0.1' },
        { key:'ibili', name:'البيليروبين غير المباشر (Indirect)',  unit:'mg/dL', ref:'0.1 - 0.9', low:0.1, high:0.9, type:'number', step:'0.1' },
        { key:'alb',   name:'الألبومين (Albumin)',    unit:'g/dL',  ref:'3.5 - 5.2', low:3.5, high:5.2, type:'number', step:'0.1' },
        { key:'tp',    name:'البروتين الكلي (Total Protein)', unit:'g/dL', ref:'6.4 - 8.3', low:6.4, high:8.3, type:'number', step:'0.1' },
        { key:'ag',    name:'نسبة A/G',               unit:'Ratio', ref:'1.0 - 2.1', low:1.0, high:2.1, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'ALT', name: 'ALT (SGPT)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'alt', name:'ALT (SGPT)', unit:'U/L', ref:'حتى 41', low:null, high:41, type:'number' }
      ]
    },
    {
      code: 'AST', name: 'AST (SGOT)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'ast', name:'AST (SGOT)', unit:'U/L', ref:'حتى 40', low:null, high:40, type:'number' }
      ]
    },
    {
      code: 'KFT', name: 'وظائف الكلى (Kidney Function Tests)', group: 'كيمياء الدم', price: 280, sampleType: 'سيرم', tat: '3 ساعات',
      parameters: [
        { key:'urea', name:'اليوريا (Urea)',             unit:'mg/dL', ref:'15 - 45', low:15, high:45, type:'number' },
        { key:'bun',  name:'نيتروجين اليوريا (BUN)',     unit:'mg/dL', ref:'7 - 20', low:7, high:20, type:'number', step:'0.1' },
        { key:'creat',name:'الكرياتينين (Creatinine)',   unit:'mg/dL', ref:'ذ: 0.7 - 1.3 / أ: 0.6 - 1.1', low:0.7, high:1.3, lowF:0.6, highF:1.1, type:'number', step:'0.01' },
        { key:'ua',   name:'حمض اليوريك (Uric Acid)',    unit:'mg/dL', ref:'ذ: 3.4 - 7.0 / أ: 2.4 - 6.0', low:3.4, high:7.0, lowF:2.4, highF:6.0, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'CREAT', name: 'كرياتينين (Creatinine)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'creat', name:'الكرياتينين (Creatinine)', unit:'mg/dL', ref:'ذ: 0.7 - 1.3 / أ: 0.6 - 1.1', low:0.7, high:1.3, lowF:0.6, highF:1.1, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'UREA', name: 'يوريا (Urea)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'urea', name:'اليوريا (Urea)', unit:'mg/dL', ref:'15 - 45', low:15, high:45, type:'number' }
      ]
    },
    {
      code: 'URIC', name: 'حمض اليوريك (Uric Acid)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'ua', name:'حمض اليوريك (Uric Acid)', unit:'mg/dL', ref:'ذ: 3.4 - 7.0 / أ: 2.4 - 6.0', low:3.4, high:7.0, lowF:2.4, highF:6.0, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'ELECT', name: 'أملاح ومعادن (Electrolytes)', group: 'كيمياء الدم', price: 250, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'na',  name:'صوديوم (Sodium)',    unit:'mEq/L', ref:'135 - 145', low:135, high:145, type:'number' },
        { key:'k',   name:'بوتاسيوم (Potassium)', unit:'mEq/L', ref:'3.5 - 5.1', low:3.5, high:5.1, type:'number', step:'0.1' },
        { key:'ca',  name:'كالسيوم كلي (Calcium)', unit:'mg/dL', ref:'8.6 - 10.2', low:8.6, high:10.2, type:'number', step:'0.1' },
        { key:'mg',  name:'ماغنسيوم (Magnesium)', unit:'mg/dL', ref:'1.7 - 2.4', low:1.7, high:2.4, type:'number', step:'0.1' },
        { key:'phos',name:'فوسفور (Phosphorus)',  unit:'mg/dL', ref:'2.5 - 4.5', low:2.5, high:4.5, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'NA', name: 'صوديوم (Sodium)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [ { key:'na', name:'صوديوم (Sodium)', unit:'mEq/L', ref:'135 - 145', low:135, high:145, type:'number' } ]
    },
    {
      code: 'K', name: 'بوتاسيوم (Potassium)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [ { key:'k', name:'بوتاسيوم (Potassium)', unit:'mEq/L', ref:'3.5 - 5.1', low:3.5, high:5.1, type:'number', step:'0.1' } ]
    },
    {
      code: 'CA', name: 'كالسيوم كلي (Calcium)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [ { key:'ca', name:'كالسيوم كلي (Calcium)', unit:'mg/dL', ref:'8.6 - 10.2', low:8.6, high:10.2, type:'number', step:'0.1' } ]
    },

    {
      code: 'IRON', name: 'دراسات الحديد (Iron Profile)', group: 'كيمياء الدم', price: 300, sampleType: 'سيرم', tat: '3 ساعات',
      parameters: [
        { key:'iron',  name:'حديد السيرم (Serum Iron)', unit:'µg/dL', ref:'ذ: 65 - 175 / أ: 50 - 170', low:65, high:175, lowF:50, highF:170, type:'number' },
        { key:'tibc',  name:'سعة ارتباط الحديد (TIBC)',  unit:'µg/dL', ref:'250 - 450', low:250, high:450, type:'number' },
        { key:'ferr',  name:'فيريتين (Ferritin)',        unit:'ng/mL', ref:'ذ: 30 - 400 / أ: 15 - 150', low:30, high:400, lowF:15, highF:150, type:'number', step:'0.1' },
        { key:'tsat',  name:'تشبع الترانسفيرين (TSAT)',  unit:'%',     ref:'20 - 50', low:20, high:50, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'FERR', name: 'فيريتين (Ferritin)', group: 'كيمياء الدم', price: 260, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [ { key:'ferr', name:'فيريتين (Ferritin)', unit:'ng/mL', ref:'ذ: 30 - 400 / أ: 15 - 150', low:30, high:400, lowF:15, highF:150, type:'number', step:'0.1' } ]
    },
    {
      code: 'VITD', name: 'فيتامين د (25-OH Vitamin D)', group: 'فيتامينات', price: 450, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'vitd', name:'فيتامين د (25-OH)', unit:'ng/mL', ref:'30 - 100 (كافٍ)', low:30, high:100, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'VITB12', name: 'فيتامين ب12 (Vitamin B12)', group: 'فيتامينات', price: 350, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'b12', name:'فيتامين B12', unit:'pg/mL', ref:'200 - 900', low:200, high:900, type:'number' }
      ]
    },
    {
      code: 'THYROID', name: 'وظائف الغدة الدرقية (TSH, FT3, FT4)', group: 'هرمونات', price: 450, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'tsh', name:'الهرمون المنبه للدرقية (TSH)', unit:'µIU/mL', ref:'0.4 - 4.0', low:0.4, high:4.0, type:'number', step:'0.01' },
        { key:'ft3', name:'Free T3', unit:'pg/mL', ref:'2.0 - 4.4', low:2.0, high:4.4, type:'number', step:'0.01' },
        { key:'ft4', name:'Free T4', unit:'ng/dL', ref:'0.93 - 1.7', low:0.93, high:1.7, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'TSH', name: 'الهرمون المنبه للدرقية (TSH)', group: 'هرمونات', price: 200, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'tsh', name:'TSH', unit:'µIU/mL', ref:'0.4 - 4.0', low:0.4, high:4.0, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'FT4', name: 'هرمون الغدة (Free T4)', group: 'هرمونات', price: 180, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'ft4', name:'Free T4', unit:'ng/dL', ref:'0.93 - 1.7', low:0.93, high:1.7, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'FT3', name: 'هرمون الغدة (Free T3)', group: 'هرمونات', price: 180, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'ft3', name:'Free T3', unit:'pg/mL', ref:'2.0 - 4.4', low:2.0, high:4.4, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'CRP', name: 'بروتين سي التفاعلي (CRP)', group: 'مناعة/التهاب', price: 150, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'crp', name:'CRP', unit:'mg/L', ref:'أقل من 5', low:null, high:5, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'ESR', name: 'سرعة الترسيب (ESR)', group: 'هيماتولوجي', price: 80, sampleType: 'دم كامل', tat: '90 دقيقة',
      parameters: [
        { key:'esr', name:'ESR', unit:'mm/hr', ref:'ذ: 0 - 15 / أ: 0 - 20', low:0, high:15, highF:20, type:'number' }
      ]
    },
    {
      code: 'URINE', name: 'تحليل بول كامل (Urine Analysis)', group: 'بول وبراز', price: 80, sampleType: 'بول عشوائي', tat: '60 دقيقة',
      parameters: [
        { key:'color',     name:'اللون (Color)',           unit:'', ref:'أصفر فاتح/كهرماني', type:'text' },
        { key:'aspect',    name:'المظهر (Aspect)',         unit:'', ref:'صافي (Clear)', type:'select', options:['صافي (Clear)','عكر قليلًا','عكر (Turbid)'] },
        { key:'spgr',      name:'الكثافة النوعية (Sp. Gravity)', unit:'', ref:'1.005 - 1.030', type:'text' },
        { key:'ph',        name:'الأس الهيدروجيني (pH)',   unit:'', ref:'4.5 - 8.0', type:'text' },
        { key:'protein',   name:'بروتين (Protein)',        unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'glucose',   name:'جلوكوز (Glucose)',        unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'ketones',   name:'أجسام كيتونية (Ketones)', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'blood',     name:'دم (Blood)',              unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'nitrite',   name:'نتريت (Nitrite)',         unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] },
        { key:'leuko',     name:'خلايا دم بيضاء (Leukocytes)', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'rbc_micro', name:'كرات دم حمراء (RBCs)',    unit:'/HPF', ref:'0 - 2', type:'text' },
        { key:'wbc_micro', name:'خلايا صديدية (Pus cells)',unit:'/HPF', ref:'0 - 5', type:'text' },
        { key:'epith',     name:'خلايا طلائية (Epithelial)',unit:'/HPF', ref:'قليل', type:'text' },
        { key:'crystals',  name:'أملاح/بلورات (Crystals)', unit:'', ref:'لا يوجد', type:'text' },
        { key:'casts',     name:'اسطوانات (Casts)',        unit:'', ref:'لا يوجد', type:'text' },
        { key:'bacteria',  name:'بكتيريا (Bacteria)',      unit:'', ref:'لا يوجد', type:'text' }
      ]
    },
    {
      code: 'STOOL', name: 'تحليل براز كامل (Stool Analysis)', group: 'بول وبراز', price: 100, sampleType: 'براز', tat: '60 دقيقة',
      parameters: [
        { key:'consistency', name:'القوام (Consistency)', unit:'', ref:'متماسك (Formed)', type:'text' },
        { key:'st_color',    name:'اللون (Color)',       unit:'', ref:'بني', type:'text' },
        { key:'mucus',       name:'مخاط (Mucus)',        unit:'', ref:'لا يوجد', type:'select', options:['لا يوجد','موجود (+)','موجود (++)'] },
        { key:'st_blood',    name:'دم (Blood)',          unit:'', ref:'لا يوجد', type:'select', options:['لا يوجد','موجود (+)','موجود (++)'] },
        { key:'parasites',   name:'طفيليات (Parasites)', unit:'', ref:'لا يوجد', type:'text' },
        { key:'ova',         name:'بويضات/كيسات (Ova/Cysts)', unit:'', ref:'لا يوجد', type:'text' },
        { key:'st_rbc',      name:'RBCs',                unit:'/HPF', ref:'0 - 1', type:'text' },
        { key:'st_wbc',      name:'WBCs (Pus cells)',    unit:'/HPF', ref:'0 - 2', type:'text' },
        { key:'undigested',  name:'بقايا طعام غير مهضوم', unit:'', ref:'لا يوجد/قليل', type:'text' }
      ]
    },

    {
      code: 'PT', name: 'سيولة الدم (PT / INR)', group: 'تجلط الدم', price: 150, sampleType: 'بلازما (سترات)', tat: '2 ساعات',
      parameters: [
        { key:'pt_patient', name:'زمن البروثرومبين (PT - Patient)', unit:'sec', ref:'11 - 13.5', low:11, high:13.5, type:'number', step:'0.1' },
        { key:'pt_control', name:'زمن البروثرومبين (Control)',      unit:'sec', ref:'11 - 13.5', type:'number', step:'0.1' },
        { key:'activity',   name:'النشاط (Activity)',                unit:'%',   ref:'70 - 100', low:70, high:100, type:'number', step:'0.1' },
        { key:'inr',        name:'INR',                              unit:'',    ref:'0.8 - 1.2 (بدون علاج)', low:0.8, high:1.2, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'PTT', name: 'زمن التجلط الجزئي (PTT)', group: 'تجلط الدم', price: 150, sampleType: 'بلازما (سترات)', tat: '2 ساعات',
      parameters: [
        { key:'ptt_patient', name:'PTT (Patient)', unit:'sec', ref:'25 - 35', low:25, high:35, type:'number', step:'0.1' },
        { key:'ptt_control', name:'PTT (Control)', unit:'sec', ref:'25 - 35', type:'number', step:'0.1' }
      ]
    },
    {
      code: 'BHCG', name: 'هرمون الحمل الرقمي (Beta HCG)', group: 'هرمونات', price: 250, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'bhcg', name:'Beta HCG', unit:'mIU/mL', ref:'غير حامل: أقل من 5', low:null, high:5, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'HCGQ', name: 'اختبار حمل (Pregnancy Test - Qualitative)', group: 'هرمونات', price: 60, sampleType: 'بول/سيرم', tat: '30 دقيقة',
      parameters: [
        { key:'hcgq', name:'نتيجة الحمل (HCG)', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'PROL', name: 'هرمون اللبن (Prolactin)', group: 'هرمونات', price: 250, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'prol', name:'Prolactin', unit:'ng/mL', ref:'ذ: 4 - 15 / أ: 5 - 23', low:4, high:15, lowF:5, highF:23, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'PSA', name: 'مستضد البروستاتا (PSA Total)', group: 'أورام', price: 300, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'psa', name:'PSA Total', unit:'ng/mL', ref:'0 - 4.0', low:0, high:4.0, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'HBSAG', name: 'فيروس التهاب الكبد ب (HBsAg)', group: 'فيروسات', price: 180, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'hbsag', name:'HBsAg', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'HCV', name: 'فيروس التهاب الكبد سي (HCV Ab)', group: 'فيروسات', price: 200, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'hcv', name:'HCV Antibodies', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'HIV', name: 'فيروس نقص المناعة (HIV Ab)', group: 'فيروسات', price: 200, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'hiv', name:'HIV I/II Antibodies', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'TROP', name: 'تروبونين (Troponin I)', group: 'إنزيمات القلب', price: 400, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'trop', name:'Troponin I', unit:'ng/mL', ref:'أقل من 0.04', low:null, high:0.04, type:'number', step:'0.001' }
      ]
    },
    {
      code: 'CKMB', name: 'CK-MB', group: 'إنزيمات القلب', price: 300, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'ckmb', name:'CK-MB', unit:'U/L', ref:'حتى 25', low:null, high:25, type:'number' }
      ]
    },
    {
      code: 'BG', name: 'فصيلة الدم (Blood Group & Rh)', group: 'هيماتولوجي', price: 80, sampleType: 'دم كامل', tat: '30 دقيقة',
      parameters: [
        { key:'abo', name:'الفصيلة (ABO Group)', unit:'', ref:'—', type:'select', options:['A','B','AB','O'] },
        { key:'rh',  name:'عامل ريسس (Rh)',     unit:'', ref:'—', type:'select', options:['Positive (+)','Negative (-)'] }
      ]
    },
    {
      code: 'SEMEN', name: 'تحليل سائل منوي (Semen Analysis)', group: 'خصوبة', price: 300, sampleType: 'سائل منوي', tat: '2 ساعات',
      parameters: [
        { key:'volume',    name:'الحجم (Volume)',           unit:'mL',      ref:'≥ 1.5', type:'number', step:'0.1' },
        { key:'ph_s',      name:'pH',                        unit:'',        ref:'7.2 - 8.0', type:'text' },
        { key:'liquef',    name:'زمن الإسالة (Liquefaction)', unit:'min',    ref:'15 - 30', type:'text' },
        { key:'visc',      name:'اللزوجة (Viscosity)',       unit:'',        ref:'طبيعية', type:'text' },
        { key:'count',     name:'التركيز (Concentration)',   unit:'million/mL', ref:'≥ 15', type:'number', step:'0.1' },
        { key:'total',     name:'العدد الكلي (Total count)', unit:'million/ejaculate', ref:'≥ 39', type:'number', step:'0.1' },
        { key:'mot_active',name:'حركة تقدمية (Progressive)', unit:'%',       ref:'≥ 32', type:'number', step:'0.1' },
        { key:'mot_total', name:'الحركة الكلية (Total motility)', unit:'%',  ref:'≥ 40', type:'number', step:'0.1' },
        { key:'morph',     name:'الأشكال الطبيعية (Morphology)', unit:'%',    ref:'≥ 4', type:'number', step:'0.1' },
        { key:'pus',       name:'خلايا صديدية (Pus cells)',  unit:'/HPF',    ref:'0 - 2', type:'text' },
        { key:'rbc_s',     name:'RBCs',                      unit:'/HPF',    ref:'0 - 2', type:'text' }
      ]
    }
  ];

  // Quick-lookup by code
  const TEST_BY_CODE = {};
  TEST_CATALOG.forEach(t => { TEST_BY_CODE[t.code] = t; });

  function getAllCatalog() {
    return (Array.isArray(db.catalog) && db.catalog.length > 0) ? db.catalog : TEST_CATALOG;
  }
  function getTestByCode(code) {
    return getAllCatalog().find(t => t.code === code) || TEST_BY_CODE[code] || null;
  }
  function getTestByName(name) {
    return getAllCatalog().find(t => t.name === name) || TEST_CATALOG.find(t => t.name === name) || null;
  }
  function getTestByCodeOrName(codeOrName) {
    return getTestByCode(codeOrName) || getTestByName(codeOrName) || null;
  }
  function reportStatusBadge(status) {
    const map = {
      Draft: { label: 'Draft', cls: 'pending' },
      Final: { label: 'Final', cls: 'review' },
      Delivered: { label: 'Delivered', cls: 'done' },
      Cancelled: { label: 'Cancelled', cls: 'review' }
    };
    const s = map[status] || map.Draft;
    return `<span class="badge ${s.cls}"><span class="badge-dot"></span>${s.label}</span>`;
  }
  function englishFlag(flag) {
    if (flag === 'H') return '<span class="print-flag-h">High ↑</span>';
    if (flag === 'L') return '<span class="print-flag-l">Low ↓</span>';
    return '<span class="print-flag-n">Normal</span>';
  }
  function formatDeliveryDate(value) {
    if (!value) return '—';
    try { return new Date(value).toLocaleDateString('en-CA'); } catch (e) { return String(value); }
  }

  // -------------------- UTILITIES --------------------
  function $(id) { return document.getElementById(id); }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function nowTime() {
    const d = new Date();
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }
  function nowTimeISO() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  }
  function formatTimeISO(iso) {
    if (!iso) return '—';
    const parts = iso.split(':');
    let h = parseInt(parts[0], 10);
    const m = parts[1] || '00';
    const ampm = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }
  function formatDateAr(iso) {
    if (!iso) return '—';
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  function formatGregorianLong(d) {
    return d.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }
  function formatHijri(d) {
    try {
      const fmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
      return fmt.format(d) + ' هـ';
    } catch (e) { return '—'; }
  }
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid() { return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8); }
  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'م';
    if (parts.length === 1) return parts[0].slice(0, 2);
    return parts[0][0] + parts[1][0];
  }

  function statusBadge(status) {
    const map = {
      done: { label: 'مكتمل', cls: 'done' },
      pending: { label: 'قيد الفحص', cls: 'pending' },
      review: { label: 'بانتظار المراجعة', cls: 'review' }
    };
    const s = map[status] || map.pending;
    return `<span class="badge ${s.cls}"><span class="badge-dot"></span>${s.label}</span>`;
  }

  function toast(msg, type) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 200ms'; }, 2600);
    setTimeout(() => { t.remove(); }, 2900);
  }

  function showFormMsg(id, text, type) {
    const el = $(id); if (!el) return;
    el.textContent = text; el.className = 'form-msg show ' + (type || '');
  }
  function clearFormMsg(id) {
    const el = $(id); if (!el) return;
    el.textContent = ''; el.className = 'form-msg';
  }

  // -------------------- RESULT HELPERS --------------------
  function getEffectiveRange(param, gender) {
    // gender: 'ذكر' / 'أنثى'
    let low = param.low;
    let high = param.high;
    if (gender === 'أنثى') {
      if (param.lowF !== undefined && param.lowF !== null) low = param.lowF;
      if (param.highF !== undefined && param.highF !== null) high = param.highF;
    }
    return { low, high };
  }

  function computeFlag(param, value, gender) {
    if (value === '' || value === null || value === undefined) return '';
    if (param.type === 'select') {
      const v = String(value).trim();
      if (!v) return '';
      const ref = String(param.ref || '');
      // simple heuristic: negative/normal options are normal
      const normalHints = ['سلبي', 'Negative', 'صافي', 'Clear', 'لا يوجد', 'طبيعية', 'متماسك', 'بني', 'أصفر', 'كهرماني', 'قليل'];
      const isNormal = normalHints.some(h => v.toLowerCase().includes(h.toLowerCase()));
      // if ref contains 'سلبي' and value is positive => abnormal
      if (ref.includes('سلبي') || ref.toLowerCase().includes('negative')) {
        if (v.includes('إيجابي') || v.toLowerCase().includes('positive')) return 'H';
        if (v.includes('سلبي') || v.toLowerCase().includes('negative')) return '';
        // trace/+/++/+++ considered abnormal-ish
        if (v.includes('+')) return 'H';
        return '';
      }
      return isNormal ? '' : '';
    }
    if (param.type === 'number') {
      const num = Number(value);
      if (isNaN(num)) return '';
      const { low, high } = getEffectiveRange(param, gender);
      if (low !== null && low !== undefined && num < low) return 'L';
      if (high !== null && high !== undefined && num > high) return 'H';
      return '';
    }
    return '';
  }

  const TEST_NAME_EN = {
    CBC:'Complete Blood Count (CBC)',FBS:'Fasting Blood Sugar (FBS)',PPBS:'Postprandial Blood Sugar (2h PP)',RBS:'Random Blood Sugar (RBS)',HBA1C:'Hemoglobin A1c (HbA1c)',
    LIPID:'Lipid Profile',LFT:'Liver Function Tests',ALT:'ALT (SGPT)',AST:'AST (SGOT)',KFT:'Kidney Function Tests',CREAT:'Creatinine',UREA:'Urea',URIC:'Uric Acid',
    ELECT:'Electrolytes',NA:'Sodium (Na)',K:'Potassium (K)',CA:'Calcium (Ca)',IRON:'Iron (Fe)',FERR:'Ferritin',VITD:'Vitamin D (25-OH)',VITB12:'Vitamin B12',
    THYROID:'Thyroid Profile (TSH, FT3, FT4)',TSH:'TSH',FT4:'Free T4',FT3:'Free T3',CRP:'C-Reactive Protein (CRP)',ESR:'ESR',
    URINE:'Complete Urine Analysis',STOOL:'Stool Analysis',PT:'Prothrombin Time (PT/INR)',PTT:'PTT',BHCG:'Pregnancy Test (Beta hCG)',HCGQ:'Quantitative Beta hCG',
    PROL:'Prolactin',PSA:'Total PSA',HBSAG:'HBsAg',HCV:'HCV Antibodies',HIV:'HIV I/II Antibodies',TROP:'Troponin I',CKMB:'CK-MB',BG:'Blood Group & Rh',SEMEN:'Semen Analysis'
  };
  const PARAM_NAME_EN = {
    CBC:{hb:'Hemoglobin',rbc:'Red Blood Cells (RBC)',hct:'Hematocrit (HCT)',mcv:'MCV',mch:'MCH',mchc:'MCHC',plt:'Platelets',wbc:'White Blood Cells (WBC)',neut:'Neutrophils',lymph:'Lymphocytes',mono:'Monocytes',eos:'Eosinophils',baso:'Basophils'},
    FBS:{fbs:'Fasting Glucose (FBS)'},PPBS:{ppbs:'2h Postprandial Glucose'},RBS:{rbs:'Random Glucose (RBS)'},HBA1C:{hba1c:'HbA1c',eag:'Estimated Average Glucose (eAG)'},
    LIPID:{chol:'Total Cholesterol',tg:'Triglycerides',hdl:'HDL Cholesterol',ldl:'LDL Cholesterol',vldl:'VLDL',risk:'Cholesterol/HDL Ratio'},
    LFT:{alt:'ALT (SGPT)',ast:'AST (SGOT)',alp:'Alkaline Phosphatase (ALP)',ggt:'GGT',tbili:'Total Bilirubin',dbili:'Direct Bilirubin',ibili:'Indirect Bilirubin',alb:'Albumin',tp:'Total Protein',ag:'A/G Ratio'},
    ALT:{alt:'ALT (SGPT)'},AST:{ast:'AST (SGOT)'},
    KFT:{urea:'Urea',bun:'BUN',creat:'Creatinine',ua:'Uric Acid'},CREAT:{creat:'Creatinine'},UREA:{urea:'Urea'},URIC:{ua:'Uric Acid'},
    ELECT:{na:'Sodium (Na)',k:'Potassium (K)',ca:'Calcium (Ca)'},NA:{na:'Sodium (Na)'},K:{k:'Potassium (K)'},CA:{ca:'Calcium (Ca)'},
    IRON:{iron:'Serum Iron',tibc:'TIBC',transf:'Transferrin Saturation'},FERR:{ferr:'Ferritin'},VITD:{vitd:'Vitamin D (25-OH)'},VITB12:{b12:'Vitamin B12'},
    THYROID:{tsh:'TSH',ft3:'Free T3',ft4:'Free T4'},TSH:{tsh:'TSH'},FT4:{ft4:'Free T4'},FT3:{ft3:'Free T3'},CRP:{crp:'CRP'},ESR:{esr:'ESR (1st hour)'},
    URINE:{color:'Color',aspect:'Appearance',spgr:'Specific Gravity',ph:'pH',protein:'Protein',glucose:'Glucose',ketones:'Ketones',blood:'Blood',nitrite:'Nitrite',leuko:'Leukocytes',rbc_micro:'RBCs',wbc_micro:'Pus Cells (WBCs)',epith:'Epithelial Cells',crystals:'Crystals',casts:'Casts',bacteria:'Bacteria'},
    STOOL:{color:'Color',consistency:'Consistency',mucus:'Mucus',blood:'Blood',parasites:'Parasites',ova:'Ova/Cysts',rbc_micro:'RBCs',wbc_micro:'Pus Cells',undigested:'Undigested Food'},
    PT:{pt_patient:'Patient PT',pt_control:'Control PT',inr:'INR',activity:'Activity',ptt:'PTT'},PTT:{ptt:'PTT'},
    BHCG:{bhcg:'Beta hCG (Qualitative)'},HCGQ:{bhcgq:'Beta hCG (Quantitative)'},
    PROL:{prol:'Prolactin'},PSA:{psa:'Total PSA'},
    HBSAG:{hbsag:'HBsAg'},HCV:{hcv:'HCV Antibodies'},HIV:{hiv:'HIV I/II Antibodies'},
    TROP:{trop:'Troponin I'},CKMB:{ckmb:'CK-MB'},BG:{abo:'ABO Group',rh:'Rh Factor'},
    SEMEN:{volume:'Volume',ph_s:'pH',liquef:'Liquefaction Time',visc:'Viscosity',count:'Concentration',total:'Total Count',mot_active:'Progressive Motility',mot_total:'Total Motility',morph:'Normal Morphology',pus:'Pus Cells',rbc:'RBCs',agglut:'Agglutination'}
  };
  function englishTestName(code, fallback) {
    const c = String(code || '').trim().toUpperCase();
    if (TEST_NAME_EN[c]) return TEST_NAME_EN[c];
    const f = String(fallback || '').trim();
    if (!f) return c || '—';
    return /[A-Za-z]/.test(f) ? f : (c || f);
  }
  function englishParamName(code, key, fallback) {
    const c = String(code || '').trim().toUpperCase();
    const k = String(key || '').trim();
    const m = PARAM_NAME_EN[c];
    if (m && m[k]) return m[k];
    const f = String(fallback || '').trim();
    return /[A-Za-z]/.test(f) ? f : (k || f || '—');
  }
  function englishValue(value) {
    const v = String(value == null ? '' : value).trim();
    if (!v) return v;
    const map = {
      'سلبي (Negative)':'Negative','سلبي':'Negative','إيجابي (Positive)':'Positive','ايجابي (Positive)':'Positive','إيجابي':'Positive','ايجابي':'Positive',
      'أصفر كهرماني':'Amber Yellow','اصفر كهرماني':'Amber Yellow','أصفر فاتح':'Light Yellow','اصفر فاتح':'Light Yellow','أصفر':'Yellow','اصفر':'Yellow',
      'بني':'Brown','بني داكن':'Dark Brown',
      'صافي (Clear)':'Clear','صافي':'Clear','عكر قليلًا':'Slightly turbid','عكر قليلا':'Slightly turbid','عكر (Turbid)':'Turbid','عكر':'Turbid',
      'طبيعي':'Normal','طبيعية':'Normal','لينة':'Soft','متماسك':'Formed','متماسك (Formed)':'Formed','سائل':'Liquid',
      'لا يوجد':'None','لا يوجد/قليل':'None/Few','قليل':'Few','معتدل':'Moderate','كثير':'Many',
      'لم يُشاهد':'Not seen','لم يشاهد':'Not seen','لا يوجد (Nil)':'Nil','لا يوجد (None)':'None','لا يوجد (No growth)':'No growth','لم يتم العزل':'Not isolated',
      'موجود (+)':'Present (+)','موجود (++)':'Present (++)','موجود (+++)':'Present (+++)','أثر (Trace)':'Trace','اثر (Trace)':'Trace',
      'ذكر':'Male','أنثى':'Female','Positive (+)':'Positive (+)','Negative (-)':'Negative (-)'
    };
    if (map[v] !== undefined) return map[v];
    if (/[A-Za-z]/.test(v)) return v.replace(/\s*\([^)]*[\u0600-\u06FF][^)]*\)\s*/g, '').trim() || v;
    // last-resort: return original only if no mapping; better than hiding value
    return v;
  }
  function englishRef(ref) {
    let s = String(ref == null ? '' : ref).trim();
    if (!s) return s;
    const repl = [
      [/(^|[^\u0600-\u06FF])ذ\s*:/g,'$1M:'],[/(^|[^\u0600-\u06FF])أ\s*:/g,'$1F:'],
      [/\(ذ\)/g,'(M)'],[/\(أ\)/g,'(F)'],
      [/حتى/g,'Up to'],[/أقل من/g,'Less than'],[/أكثر من/g,'More than'],[/طبيعي(?:ة)?/g,'Normal'],
      [/مرغوب:/g,'Desirable:'],[/كافٍ/g,'Sufficient'],[/نقص/g,'Deficiency'],[/غير كافٍ/g,'Insufficient'],[/سمية محتملة/g,'Possible toxicity'],
      [/سالب/g,'Negative'],[/موجب/g,'Positive'],[/لا يوجد\/قليل/g,'None/Few'],[/لا يوجد/g,'None'],[/قليلًا|قليلا/g,'slightly'],[/قليل/g,'Few'],[/معتدل/g,'Moderate'],[/كثير/g,'Many'],
      [/أصفر فاتح\/كهرماني/g,'Light yellow/Amber'],[/أصفر فاتح/g,'Light yellow'],[/كهرماني/g,'Amber'],[/صافي \(Clear\)/g,'Clear'],[/صافي/g,'Clear'],
      [/متماسك \(Formed\)/g,'Formed'],[/متماسك/g,'Formed'],[/بني/g,'Brown'],
      [/حسب المرحلة/g,'By phase'],[/ساعة/g,'hour'],[/ثانية/g,'sec'],[/غير حامل/g,'Non-pregnant'],[/أسبوع/g,'week'],
      [/بدون علاج/g,'untreated'],[/ذكر/g,'Male'],[/أنثى/g,'Female'],[/عكر/g,'Turbid']
    ];
    for (const [a,b] of repl) s = s.replace(a,b);
    // fallback for any remaining M/F markers
    s = s.replace(/ذ\s*:/g,'M:').replace(/أ\s*:/g,'F:').replace(/\(ذ\)/g,'(M)').replace(/\(أ\)/g,'(F)');
    // remove any leftover Arabic parenthetical labels when Latin equivalent already present
    s = s.replace(/\s*\(([^)]*[\u0600-\u06FF][^)]*)\)/g, (m) => {
      // keep if the whole thing has no latin outside; otherwise drop arabic-only parenthetical
      return '';
    });
    return s.trim();
  }

  function flagLabel(flag) {
    if (flag === 'H') return '<span class="flag flag-h">مرتفع ↑</span>';
    if (flag === 'L') return '<span class="flag flag-l">منخفض ↓</span>';
    return '<span class="flag flag-n">طبيعي</span>';
  }
  function flagLabelShort(flag) {
    if (flag === 'H') return '<span class="flag flag-h">مرتفع</span>';
    if (flag === 'L') return '<span class="flag flag-l">منخفض</span>';
    return '<span class="flag flag-n">طبيعي</span>';
  }

  function buildResultSummary(sample) {
    // Build a short human-readable summary from structured results
    if (sample.results && sample.results.length > 0) {
      const abnormals = sample.results.filter(r => r.flag === 'H' || r.flag === 'L');
      if (abnormals.length === 0) return 'كل النتائج ضمن المعدل الطبيعي.';
      const parts = abnormals.slice(0, 4).map(r => {
        const name = r.name || r.key;
        return name + (r.flag === 'H' ? ' (مرتفع)' : ' (منخفض)');
      });
      return parts.join('، ') + (abnormals.length > 4 ? ` + ${abnormals.length - 4} أخرى` : '');
    }
    return sample.resultText || '';
  }

  // -------------------- DATA / STORAGE --------------------
  function makeResult(testCode, key, value) {
    const t = getTestByCode(testCode);
    if (!t) return null;
    const p = t.parameters.find(x => x.key === key);
    if (!p) return null;
    return { key: p.key, name: p.name, value: value, unit: p.unit || '', ref: p.ref || '' };
  }

  function buildResultsForSample(testCode, valuesMap, gender) {
    const t = getTestByCode(testCode);
    if (!t) return [];
    return t.parameters.map(p => {
      const raw = (valuesMap && Object.prototype.hasOwnProperty.call(valuesMap, p.key)) ? valuesMap[p.key] : '';
      const flag = computeFlag(p, raw, gender);
      return {
        key: p.key,
        name: p.name,
        value: raw,
        unit: p.unit || '',
        ref: p.ref || '',
        flag: flag
      };
    });
  }

  // -------------------- API CLIENT --------------------
  async function apiCall(path, options) {
    const opts = Object.assign({ credentials: 'same-origin', headers: {} }, options || {});
    if (opts.body && typeof opts.body !== 'string') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    let res;
    try {
      res = await fetch(API_BASE + path, opts);
    } catch (e) {
      const err = new Error('تعذر الاتصال بالسيرفر. تحقق من اتصال الإنترنت.');
      err.offline = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'حدث خطأ غير متوقع في السيرفر.');
      err.status = res.status;
      if (res.status === 401 && currentUser) handleSessionExpired();
      throw err;
    }
    return data;
  }

  async function fetchState() {
    return apiCall('/api/state');
  }

  async function fetchExtras() {
    const [reports, catalog, doctors] = await Promise.all([
      apiCall('/api/reports'),
      apiCall('/api/catalog'),
      apiCall('/api/doctors')
    ]);
    db.reports = reports.reports || [];
    db.catalog = catalog.catalog || [];
    db.doctors = doctors.doctors || [];
  }

  // -------------------- AUTH --------------------
  async function login(username, password, remember) {
    try {
      const res = await apiCall('/api/auth/login', {
        method: 'POST',
        body: { username: username, password: password, remember: !!remember }
      });
      if (remember) localStorage.setItem(REMEMBER_KEY, username);
      else localStorage.removeItem(REMEMBER_KEY);
      return { ok: true, user: res.user };
    } catch (e) {
      return { ok: false, msg: e.message };
    }
  }

  function handleSessionExpired() {
    stopSync();
    currentUser = null;
    db = { meta: {}, samples: [], reports: [], catalog: [], doctors: [] };
    showLogin();
    toast('انتهت الجلسة. يرجى تسجيل الدخول من جديد.', 'warn');
  }

  async function logout() {
    try { await apiCall('/api/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    stopSync();
    currentUser = null;
    db = { meta: {}, samples: [], reports: [], catalog: [], doctors: [] };
    showLogin();
    toast('تم تسجيل الخروج بنجاح.');
  }
  function applyRolePermissions() {
    const isAdmin = currentUser && currentUser.role === 'admin';
    qa('[data-admin-only="true"]').forEach(el => { el.style.display = isAdmin ? '' : 'none'; });
  }

  // -------------------- RENDERING --------------------
  let db = { meta: {}, samples: [], reports: [], catalog: [], doctors: [] };
  let currentUser = null;
  let dashPage = 1;
  let lastRevision = -1;
  let syncTimer = null;
  let adminFilteredReports = [];
  let patientSearchTimer = null;
  let selectedExistingPatient = null;
  const DASH_PAGE_SIZE = 5;

  function getTodaySamples() {
    const t = todayISO();
    return db.samples.filter(s => s.date === t);
  }

  function computeStats() {
    const today = getTodaySamples();
    const patients = today.length;
    const pending = today.filter(s => s.status === 'pending').length;
    const review = today.filter(s => s.status === 'review').length;
    const ready = today.filter(s => s.status === 'done').length;
    const revenue = today.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
    return { patients, pending, review, ready, revenue, pendingTotal: pending + review };
  }

  function renderStats() {
    const st = computeStats();
    $('statPatients').textContent = st.patients;
    $('statPending').textContent = st.pendingTotal;
    $('statReady').textContent = st.ready;
    $('statRevenue').textContent = st.revenue.toLocaleString('ar-EG');
    $('statPatientsFoot').textContent = st.patients > 0 ? `إجمالي المسجلين اليوم: ${st.patients}` : 'لا توجد تسجيلات اليوم';
    $('statPendingFoot').textContent = st.review > 0 ? `${st.review} عينة بانتظار المراجعة` : (st.pending > 0 ? 'جاري العمل على العينات' : 'لا توجد عينات معلقة');
    $('statReadyFoot').textContent = st.ready > 0 ? 'جاهزة للتسليم للمرضى' : 'لا توجد تقارير جاهزة بعد';
    $('statRevenueFoot').textContent = st.patients > 0 ? 'محسوب من فواتير اليوم' : '—';
  }

  function renderDashboardTable() {
    const filter = $('dashFilter').value;
    let rows = getTodaySamples().slice().sort((a,b) => (b.time || '').localeCompare(a.time || '') || b.id.localeCompare(a.id));
    if (filter !== 'all') rows = rows.filter(s => s.status === filter);
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / DASH_PAGE_SIZE));
    if (dashPage > pages) dashPage = pages;
    const start = (dashPage - 1) * DASH_PAGE_SIZE;
    const pageRows = rows.slice(start, start + DASH_PAGE_SIZE);
    const tbody = $('dashSamplesBody');
    if (pageRows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-row">لا توجد عينات مطابقة.</td></tr>`;
    } else {
      tbody.innerHTML = pageRows.map(s => {
        const action = s.status === 'done'
          ? `<button class="action-link" data-action="print-report" data-id="${escapeHtml(s.id)}">
               <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M7 8V3H17V8" stroke="currentColor" stroke-width="1.6"/><path d="M7 17H5C3.89543 17 3 16.1046 3 15V10C3 8.89543 3.89543 8 5 8H19C20.1046 8 21 8.89543 21 10V15C21 16.1046 20.1046 17 19 17H17" stroke="currentColor" stroke-width="1.6"/><rect x="7" y="14" width="10" height="7" rx="1" stroke="currentColor" stroke-width="1.6"/></svg>
               طباعة التقرير
             </button>`
          : `<button class="action-link muted" data-action="view-sample" data-id="${escapeHtml(s.id)}">
               <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M2 12C2 12 5 5 12 5C19 5 22 12 22 12C22 12 19 19 12 19C5 19 2 12 2 12Z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg>
               عرض التفاصيل
             </button>`;
        return `
          <tr>
            <td><span class="cell-id">${escapeHtml(s.id)}</span></td>
            <td>
              <div class="patient-cell">
                <span class="patient-avatar">${escapeHtml(initials(s.patient))}</span>
                <span class="patient-name">${escapeHtml(s.patient)}</span>
              </div>
            </td>
            <td class="test-type">${escapeHtml(s.test)}</td>
            <td>${statusBadge(s.status)}</td>
            <td class="time-cell">${escapeHtml(formatTimeISO(s.time))}</td>
            <td>${action}</td>
          </tr>`;
      }).join('');
    }
    const from = total === 0 ? 0 : start + 1;
    const to = Math.min(start + DASH_PAGE_SIZE, total);
    $('dashTableCount').innerHTML = `عرض <strong>${from} - ${to}</strong> من أصل <strong>${total}</strong> عينة اليوم`;
    const pager = $('dashPager');
    let html = '';
    html += `<button class="pager-btn" data-page="prev" ${dashPage <= 1 ? 'disabled' : ''}>‹</button>`;
    for (let p = 1; p <= pages; p++) {
      if (p <= 5 || p === pages) html += `<button class="pager-btn ${p === dashPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
      else if (p === 6) html += `<span style="padding:0 4px;color:#999;">…</span>`;
    }
    html += `<button class="pager-btn" data-page="next" ${dashPage >= pages ? 'disabled' : ''}>›</button>`;
    pager.innerHTML = html;
  }

  function renderRecentPatients() {
    const list = $('recentPatientsList');
    const items = db.samples.slice().sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 6);
    if (items.length === 0) {
      list.innerHTML = '<li class="recent-empty">لا يوجد مرضى مسجلون بعد.</li>';
      return;
    }
    list.innerHTML = items.map(s => `
      <li class="recent-item">
        <div>
          <span class="recent-name">${escapeHtml(s.patient)}</span>
          <span class="recent-meta">${escapeHtml(s.test)} • <span style="color:#5E8575;font-weight:700;">${escapeHtml(s.id)}</span></span>
        </div>
        <span class="recent-time">${escapeHtml(formatTimeISO(s.time))}</span>
      </li>
    `).join('');
  }

  function getResultSummaryText(s) {
    if (s.resultText && s.resultText.trim()) return s.resultText;
    return buildResultSummary(s);
  }

  function renderResultsPage() {
    const qv = ($('resultsSearch').value || '').trim().toLowerCase();
    let rows = db.samples.slice();
    rows.sort((a,b) => {
      const w = { pending: 0, review: 1, done: 2 };
      const dw = (w[a.status] ?? 9) - (w[b.status] ?? 9);
      if (dw !== 0) return dw;
      return (b.date + b.time).localeCompare(a.date + a.time);
    });
    if (qv) rows = rows.filter(s => (s.id + ' ' + s.patient + ' ' + s.test).toLowerCase().includes(qv));
    const tbody = $('resultsBody');
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-row">لا توجد عينات مطابقة.</td></tr>`;
    } else {
      tbody.innerHTML = rows.map(s => {
        const summary = getResultSummaryText(s);
        const hasAbnormal = (s.results || []).some(r => r.flag === 'H' || r.flag === 'L');
        const summaryHtml = summary
          ? `<span style="color:${hasAbnormal ? '#A35D4E' : '#4A5E55'};font-weight:600;">${escapeHtml(summary)}</span>`
          : '<span style="color:#A0A6A4;">— لم تُدخل بعد</span>';
        return `
        <tr>
          <td><span class="cell-id">${escapeHtml(s.id)}</span></td>
          <td>
            <div class="patient-cell">
              <span class="patient-avatar">${escapeHtml(initials(s.patient))}</span>
              <span class="patient-name">${escapeHtml(s.patient)}</span>
            </div>
          </td>
          <td class="test-type">${escapeHtml(s.test)}</td>
          <td>${statusBadge(s.status)}</td>
          <td class="result-summary-cell">${summaryHtml}</td>
          <td>
            <button class="action-link" data-action="edit-result" data-id="${escapeHtml(s.id)}">
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M12 20h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              إدخال / تعديل
            </button>
          </td>
        </tr>`;
      }).join('');
    }
    $('resultsCount').innerHTML = `إجمالي العينات: <strong>${rows.length}</strong>`;
  }

  function renderReportsPage() {
    const qv = ($('reportsSearch') ? $('reportsSearch').value : '').trim().toLowerCase();
    let rows = (db.reports || []).slice().sort((a, b) => {
      const ad = String(a.delivery_date || a.date || '');
      const bd = String(b.delivery_date || b.date || '');
      return bd.localeCompare(ad) || String(b.report_number).localeCompare(String(a.report_number));
    });
    if (qv) {
      rows = rows.filter(r => [r.report_number, r.patient, r.file_number, r.doctor_name, r.status, (r.tests || []).map(t => t.name).join(' ')]
        .join(' ').toLowerCase().includes(qv));
    }
    const tbody = $('reportsBody');
    if (!tbody) return;
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-row">لا توجد تقارير مطابقة.</td></tr>`;
    } else {
      const isAdmin = currentUser && currentUser.role === 'admin';
      tbody.innerHTML = rows.map(r => {
        const canPrint = ['Final', 'Delivered'].includes(r.status);
        const testNames = (r.tests || []).map(t => t.name).join('، ');
        return `
          <tr>
            <td><span class="cell-id">${escapeHtml(r.report_number)}</span><div class="sub-cell">${escapeHtml(testNames)}</div></td>
            <td>
              <div class="patient-cell">
                <span class="patient-avatar">${escapeHtml(initials(r.patient))}</span>
                <span class="patient-name">${escapeHtml(r.patient)}</span>
              </div>
              <div class="sub-cell">File: ${escapeHtml(r.file_number || '—')}</div>
            </td>
            <td>${escapeHtml(r.doctor_name || '—')}</td>
            <td>${reportStatusBadge(r.status)}</td>
            <td><span class="count-pill">${Number(r.print_count) || 0}</span></td>
            <td class="time-cell">${escapeHtml(formatDeliveryDate(r.first_printed_at))}</td>
            <td>
              <div class="row-actions">
                <button class="action-link" data-action="preview-report" data-id="${r.id}">معاينة</button>
                ${canPrint ? `<button class="action-link" data-action="print-report" data-id="${r.id}">طباعة</button>` : `<button class="action-link muted" title="التقرير يجب أن يكون Final أو Delivered">طباعة</button>`}
                <button class="action-link muted" data-action="export-word" data-id="${r.id}">Word</button>
                <button class="action-link muted" data-action="export-excel" data-id="${r.id}">Excel</button>
                ${isAdmin ? `<button class="action-link muted" data-action="report-details" data-id="${r.id}">سجلات</button>` : ''}
              </div>
            </td>
          </tr>`;
      }).join('');
    }
    $('reportsCount').innerHTML = `عدد التقارير: <strong>${rows.length}</strong>`;
  }

  function renderInvoicesPage() {
    const today = todayISO();
    let rows = db.samples.slice().sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time));
    rows.sort((a,b) => {
      const at = a.date === today ? 0 : 1;
      const bt = b.date === today ? 0 : 1;
      if (at !== bt) return at - bt;
      return (b.date + b.time).localeCompare(a.date + a.time);
    });
    const todayRows = rows.filter(s => s.date === today);
    const total = todayRows.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
    const count = todayRows.length;
    const avg = count ? Math.round(total / count) : 0;
    $('invTotal').textContent = total.toLocaleString('ar-EG');
    $('invCount').textContent = count.toLocaleString('ar-EG');
    $('invAvg').textContent = avg.toLocaleString('ar-EG');
    const tbody = $('invoicesBody');
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-row">لا توجد فواتير.</td></tr>`;
    } else {
      tbody.innerHTML = rows.map((s) => {
        const invNo = 'INV-' + s.id.replace('LAB-', '');
        return `
          <tr>
            <td><span class="cell-id">${escapeHtml(invNo)}</span></td>
            <td><span class="patient-name">${escapeHtml(s.patient)}</span></td>
            <td class="test-type">${escapeHtml(s.test)}</td>
            <td class="money-cell">${Number(s.price || 0).toLocaleString('ar-EG')} ج.م</td>
            <td class="time-cell">${escapeHtml(formatTimeISO(s.time))} ${s.date !== today ? `<span style="color:#A0A6A4;font-size:11px;">(${escapeHtml(s.date)})</span>` : ''}</td>
            <td><span class="badge paid"><span class="badge-dot"></span>مدفوعة</span></td>
          </tr>`;
      }).join('');
    }
    $('invoicesCount').innerHTML = `إجمالي الفواتير المعروضة: <strong>${rows.length}</strong>`;
  }

  function renderCatalogPage() {
    const qv = ($('catalogSearch').value || '').trim().toLowerCase();
    const groupF = ($('catalogGroup') ? $('catalogGroup').value : 'all');
    let rows = getAllCatalog().slice();
    if (groupF && groupF !== 'all') rows = rows.filter(t => t.group === groupF);
    if (qv) rows = rows.filter(t => (t.code + ' ' + t.name + ' ' + t.group + ' ' + (t.sampleType||'')).toLowerCase().includes(qv));
    const tbody = $('catalogBody');
    tbody.innerHTML = rows.map(t => `
      <tr>
        <td><span class="cell-id" style="direction:ltr;">${escapeHtml(t.code)}</span></td>
        <td><span class="patient-name">${escapeHtml(t.name)}</span></td>
        <td>${escapeHtml(t.group)}</td>
        <td>${escapeHtml(t.sampleType || '—')}</td>
        <td class="money-cell">${Number(t.price).toLocaleString('ar-EG')}</td>
        <td class="time-cell">${escapeHtml(t.tat || '—')}</td>
        <td style="text-align:center;"><span class="count-pill">${t.parameters.length}</span></td>
        <td><button class="action-link muted" data-action="view-test" data-code="${escapeHtml(t.code)}">عرض المكونات</button></td>
      </tr>
    `).join('');
    $('catalogCount').innerHTML = `عدد التحاليل: <strong>${rows.length}</strong>`;

    // fill group filter options once
    const sel = $('catalogGroup');
    if (sel && sel.options.length <= 1) {
      const groups = Array.from(new Set(TEST_CATALOG.map(t => t.group)));
      groups.forEach(g => {
        const opt = document.createElement('option');
        opt.value = g; opt.textContent = g;
        sel.appendChild(opt);
      });
    }
  }

  function viewTestDefinition(code) {
    const t = getTestByCode(code);
    if (!t) return;
    const rows = t.parameters.map(p => `
      <tr>
        <td style="font-weight:600;color:#2B302E;">${escapeHtml(p.name)}</td>
        <td style="direction:ltr;text-align:right;color:#6A716E;">${escapeHtml(p.unit || '—')}</td>
        <td style="color:#5B8A8B;font-weight:600;">${escapeHtml(p.ref || '—')}</td>
      </tr>
    `).join('');
    const body = `
      <div class="test-def-meta">
        <span class="test-def-chip"><strong>الكود:</strong> <span style="direction:ltr;display:inline-block;">${escapeHtml(t.code)}</span></span>
        <span class="test-def-chip"><strong>القسم:</strong> ${escapeHtml(t.group)}</span>
        <span class="test-def-chip"><strong>العينة:</strong> ${escapeHtml(t.sampleType || '—')}</span>
        <span class="test-def-chip"><strong>السعر:</strong> ${Number(t.price).toLocaleString('ar-EG')} ج.م</span>
      </div>
      <div class="table-wrap" style="margin-top:10px;">
        <table class="data-table mini-table">
          <thead><tr><th>المكوّن (Parameter)</th><th>الوحدة</th><th>المعدل الطبيعي (Reference)</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="ref-note">* المعدلات المرجعية إرشادية عامة للبالغين وقد تختلف حسب طريقة/جهاز المختبر والفئة العمرية.</p>
    `;
    openInfoModal(t.name, 'مكونات التحليل والمعدلات الطبيعية المرجعية.', body);
  }

  async function renderSettingsUsers() {
    const tbody = $('usersBody');
    const last = db.meta ? db.meta.lastBackup : null;
    const lastEl = $('lastBackupTime');
    if (lastEl) lastEl.textContent = last ? formatBackupTime(last) : 'لم يتم بعد';
    const note = $('backupNote');
    if (note) note.textContent = last ? ('آخر نسخة احتياطية: ' + formatBackupTime(last)) : 'آخر نسخة احتياطية: لم يتم بعد.';
    if (!tbody) return;
    if (!currentUser || currentUser.role !== 'admin') { tbody.innerHTML = ''; return; }
    const settingsPage = $('page-settings');
    if (settingsPage && !settingsPage.classList.contains('active')) return;
    let users = [];
    try {
      const res = await apiCall('/api/users');
      users = res.users || [];
    } catch (e) {
      users = [];
    }
    tbody.innerHTML = users.map(u => `
      <tr>
        <td>
          <div class="patient-cell">
            <span class="patient-avatar">${escapeHtml(u.avatar || initials(u.name))}</span>
            <span class="patient-name">${escapeHtml(u.name)}</span>
          </div>
        </td>
        <td><span class="cell-id" style="direction:ltr;text-align:right;">${escapeHtml(u.username)}</span></td>
        <td>${escapeHtml(u.roleLabel)}</td>
        <td><span class="badge done"><span class="badge-dot"></span>مفعّل</span></td>
        <td><button class="btn-secondary btn-table" type="button" data-action="change-password" data-user="${escapeHtml(u.username)}" data-name="${escapeHtml(u.name)}">تغيير كلمة المرور</button></td>
      </tr>
    `).join('');
  }

  function openPasswordModal(username, name) {
    const body = `
      <form id="passwordForm" novalidate>
        <p class="modal-text">تغيير كلمة المرور للمستخدم: <strong>${escapeHtml(name || username)}</strong> (<span style="direction:ltr;display:inline-block;">${escapeHtml(username)}</span>)</p>
        <div class="field">
          <label class="field-label" for="newPassword">كلمة المرور الجديدة</label>
          <div class="field-input-wrap">
            <input class="field-input" type="password" id="newPassword" autocomplete="new-password" placeholder="8 أحرف على الأقل" />
          </div>
        </div>
        <div class="field" style="margin-top:10px;">
          <label class="field-label" for="newPassword2">تأكيد كلمة المرور</label>
          <div class="field-input-wrap">
            <input class="field-input" type="password" id="newPassword2" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" />
          </div>
        </div>
        <div id="passwordMsg" class="form-msg" aria-live="polite"></div>
        <div style="display:flex;gap:10px;margin-top:14px;">
          <button class="btn-primary" type="submit" id="savePasswordBtn">حفظ كلمة المرور</button>
          <button class="btn-secondary" type="button" id="cancelPasswordBtn">إلغاء</button>
        </div>
      </form>`;
    openInfoModal('تغيير كلمة المرور', 'ستُلغى كل جلسات هذا المستخدم بعد التغيير.', body);
    const form = $('passwordForm');
    const msg = $('passwordMsg');
    $('cancelPasswordBtn').addEventListener('click', closeInfoModal);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'form-msg';
      msg.textContent = '';
      const p1 = $('newPassword').value;
      const p2 = $('newPassword2').value;
      if (p1.length < 8) { msg.textContent = 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.'; msg.className = 'form-msg show error'; return; }
      if (p1 !== p2) { msg.textContent = 'كلمتا المرور غير متطابقتين.'; msg.className = 'form-msg show error'; return; }
      const btn = $('savePasswordBtn');
      btn.disabled = true;
      try {
        await apiCall('/api/admin/users/' + encodeURIComponent(username) + '/password', { method: 'POST', body: { password: p1 } });
        closeInfoModal();
        renderSettingsUsers();
        toast('تم تحديث كلمة مرور ' + (name || username) + '.');
        if (currentUser && currentUser.username === username) {
          await logout();
          toast('تم تغيير كلمة مرورك. يرجى تسجيل الدخول من جديد.', 'warn');
        }
      } catch (err) {
        msg.textContent = err.message;
        msg.className = 'form-msg show error';
        btn.disabled = false;
      }
    });
  }

  function formatBackupTime(isoStr) {
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('ar-EG', { year:'numeric', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });
    } catch (e) { return isoStr; }
  }

  function fillTestSelect(sel, placeholder) {
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = `<option value="">${placeholder || 'اختر نوع التحليل...'}</option>`;
    const groups = {};
    getAllCatalog().forEach(t => {
      if (!groups[t.group]) groups[t.group] = [];
      groups[t.group].push(t);
    });
    Object.keys(groups).sort().forEach(g => {
      const og = document.createElement('optgroup');
      og.label = g;
      groups[g].forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.code;
        opt.textContent = t.name + '  (' + t.code + ')';
        og.appendChild(opt);
      });
      sel.appendChild(og);
    });
    if (current) sel.value = current;
  }

  function populateTestSelect() {
    fillTestSelect($('pTest'), 'اختر نوع التحليل...');
    qa('.extra-test-code').forEach(sel => fillTestSelect(sel, 'اختر تحليلًا إضافيًا...'));
  }

  function renderAll() {
    populateTestSelect();
    renderStats();
    renderDashboardTable();
    renderRecentPatients();
    renderResultsPage();
    renderReportsPage();
    renderInvoicesPage();
    renderCatalogPage();
    renderSettingsUsers();
    fillDoctorLists();
    renderAdminCatalog();
    renderAdminReports();
    updateLastUpdate();
  }

  function updateLastUpdate() {
    const el = $('lastUpdate');
    if (el) el.textContent = 'اليوم ' + nowTime();
  }

  // -------------------- NAVIGATION --------------------
  function showLogin() {
    $('loginScreen').style.display = '';
    $('appShell').style.display = 'none';
    document.body.classList.remove('app-mode');
  }
  function showApp() {
    $('loginScreen').style.display = 'none';
    $('appShell').style.display = 'flex';
    document.body.classList.add('app-mode');
  }
  function navigateTo(page) {
    const allowed = ['dashboard','patients','results','reports','invoices','catalog','settings'];
    if (!allowed.includes(page)) page = 'dashboard';
    if (page === 'settings' && (!currentUser || currentUser.role !== 'admin')) {
      toast('هذه الصفحة متاحة للأدمن فقط.', 'warn');
      page = 'dashboard';
    }
    qa('.nav-item').forEach(li => { li.classList.toggle('active', li.getAttribute('data-page') === page); });
    qa('.page').forEach(sec => { sec.classList.toggle('active', sec.id === 'page-' + page); });
    if (page === 'dashboard') { renderStats(); renderDashboardTable(); }
    if (page === 'patients') { renderRecentPatients(); }
    if (page === 'results') { renderResultsPage(); }
    if (page === 'reports') { renderReportsPage(); }
    if (page === 'invoices') { renderInvoicesPage(); }
    if (page === 'catalog') { renderCatalogPage(); }
    if (page === 'settings') { renderSettingsUsers(); renderAdminReports(); renderAdminCatalog(); fillDoctorLists(); }
    try { history.replaceState(null, '', '#'+page); } catch(e) { location.hash = '#'+page; }
    const main = document.querySelector('.main');
    if (main) main.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function currentPage() {
    const h = (location.hash || '').replace('#','');
    return h || 'dashboard';
  }

  // -------------------- ACTIONS --------------------
  function openSearchModal() {
    $('searchModal').classList.add('show');
    $('searchModal').setAttribute('aria-hidden', 'false');
    $('globalSearchInput').value = '';
    $('globalSearchResults').innerHTML = '<div class="search-empty">اكتب رقم العينة أو اسم المريض لعرض النتائج.</div>';
    setTimeout(() => $('globalSearchInput').focus(), 50);
  }
  function closeSearchModal() {
    $('searchModal').classList.remove('show');
    $('searchModal').setAttribute('aria-hidden', 'true');
  }
  function openInfoModal(title, sub, bodyHtml, wide) {
    $('infoModalTitle').textContent = title || 'تنبيه';
    $('infoModalSub').textContent = sub || '';
    $('infoModalBody').innerHTML = bodyHtml || '';
    const modal = $('infoModal').querySelector('.modal');
    if (wide) modal.classList.add('modal-xl'); else modal.classList.remove('modal-xl');
    $('infoModal').classList.add('show');
    $('infoModal').setAttribute('aria-hidden', 'false');
  }
  function closeInfoModal() {
    $('infoModal').classList.remove('show');
    $('infoModal').setAttribute('aria-hidden', 'true');
  }

  function viewSample(id) {
    const s = db.samples.find(x => x.id === id);
    if (!s) { toast('لم يتم العثور على العينة.', 'error'); return; }
    const t = getTestByCodeOrName(s.testCode || s.test);
    const rows = (s.results && s.results.length > 0) ? s.results.map(r => {
      const flag = r.flag || (t ? computeFlag((t.parameters.find(p=>p.key===r.key)||{}), r.value, s.gender) : '');
      const flagCls = flag === 'H' ? 'flag-h' : (flag === 'L' ? 'flag-l' : 'flag-n');
      const flagTxt = flag === 'H' ? 'مرتفع ↑' : (flag === 'L' ? 'منخفض ↓' : 'طبيعي');
      const valEmpty = (r.value === '' || r.value === null || r.value === undefined);
      return `
        <tr class="${flag==='H'?'row-high':(flag==='L'?'row-low':'')}">
          <td style="font-weight:600;color:#2B302E;">${escapeHtml(r.name)}</td>
          <td class="result-val ${flag==='H'?'val-high':(flag==='L'?'val-low':'')}">${valEmpty ? '<span style="color:#A0A6A4;">—</span>' : escapeHtml(r.value)}</td>
          <td style="direction:ltr;text-align:right;color:#6A716E;">${escapeHtml(r.unit || '—')}</td>
          <td style="color:#5B8A8B;font-size:12.5px;">${escapeHtml(r.ref || '—')}</td>
          <td>${valEmpty ? '<span style="color:#A0A6A4;font-size:12px;">—</span>' : `<span class="flag ${flagCls}">${flagTxt}</span>`}</td>
        </tr>`;
    }).join('') : `<tr><td colspan="5" class="empty-row">لا توجد نتائج مُدخلة لهذا التحليل.</td></tr>`;

    const body = `
      <div class="sample-summary">
        <div class="sample-summary-grid">
          <div class="ss-item"><span class="ss-k">رقم العينة</span><span class="ss-v" style="direction:ltr;text-align:right;">${escapeHtml(s.id)}</span></div>
          <div class="ss-item"><span class="ss-k">اسم المريض</span><span class="ss-v">${escapeHtml(s.patient)}</span></div>
          <div class="ss-item"><span class="ss-k">العمر / النوع</span><span class="ss-v">${escapeHtml((s.age || '—') + ' / ' + (s.gender || '—'))}</span></div>
          <div class="ss-item"><span class="ss-k">التاريخ / الوقت</span><span class="ss-v">${escapeHtml(formatDateAr(s.date))} - ${escapeHtml(formatTimeISO(s.time))}</span></div>
          <div class="ss-item"><span class="ss-k">نوع التحليل</span><span class="ss-v">${escapeHtml(s.test)}</span></div>
          <div class="ss-item"><span class="ss-k">الحالة</span><span class="ss-v">${statusBadge(s.status)}</span></div>
        </div>
      </div>
      <div class="table-wrap" style="margin-top:14px;">
        <table class="data-table mini-table results-table">
          <thead><tr>
            <th>الاختبار (Test)</th>
            <th>النتيجة (Result)</th>
            <th>الوحدة (Unit)</th>
            <th>المعدل الطبيعي (Reference)</th>
            <th>الحالة</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${s.notes ? `<div class="sample-notes"><strong>ملاحظات:</strong> ${escapeHtml(s.notes)}</div>` : ''}
      <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">
        <button class="btn-primary" type="button" id="viewToEditBtn" data-id="${escapeHtml(s.id)}">إدخال / تعديل النتيجة</button>
        ${s.reportId ? `<button class="btn-secondary" type="button" id="viewToPrintBtn" data-id="${escapeHtml(s.reportId)}">معاينة التقرير</button>` : ''}
      </div>
    `;
    openInfoModal('تفاصيل العينة والنتيجة', 'عرض نتيجة التحليل مقارنة بالمعدلات الطبيعية.', body, true);
    setTimeout(() => {
      const ebtn = $('viewToEditBtn');
      const pbtn = $('viewToPrintBtn');
      if (ebtn) ebtn.addEventListener('click', () => { closeInfoModal(); openEditResult(id); });
      if (pbtn) pbtn.addEventListener('click', () => { closeInfoModal(); openReportPreview(pbtn.getAttribute('data-id')); });
    }, 0);
  }

  function openEditResult(id) {
    const s = db.samples.find(x => x.id === id);
    if (!s) { toast('لم يتم العثور على العينة.', 'error'); return; }
    const t = getTestByCodeOrName(s.testCode || s.test);
    // ensure results array matches test definition
    if (t) {
      const existing = Array.isArray(s.results) ? s.results : [];
      s.results = t.parameters.map(p => {
        const found = existing.find(r => r.key === p.key);
        return {
          key: p.key,
          name: p.name,
          value: found ? found.value : '',
          unit: p.unit || '',
          ref: p.ref || '',
          flag: found ? found.flag : ''
        };
      });
    } else if (!Array.isArray(s.results)) {
      s.results = [];
    }

    const paramRows = (t && t.parameters.length > 0) ? t.parameters.map(p => {
      const existing = (s.results || []).find(r => r.key === p.key);
      const val = existing ? (existing.value ?? '') : '';
      const flag = computeFlag(p, val, s.gender);
      const flagCls = flag === 'H' ? 'flag-h' : (flag === 'L' ? 'flag-l' : 'flag-n');
      const flagTxt = flag === 'H' ? 'مرتفع' : (flag === 'L' ? 'منخفض' : (val === '' ? '—' : 'طبيعي'));
      let inputHtml = '';
      if (p.type === 'select') {
        const opts = (p.options || []).map(o => `<option value="${escapeHtml(o)}" ${String(val)===String(o)?'selected':''}>${escapeHtml(o)}</option>`).join('');
        inputHtml = `<select class="result-input" data-key="${escapeHtml(p.key)}"><option value="">— اختر —</option>${opts}</select>`;
      } else if (p.type === 'text') {
        inputHtml = `<input class="result-input" data-key="${escapeHtml(p.key)}" type="text" value="${escapeHtml(val)}" placeholder="—" />`;
      } else {
        const step = p.step || '1';
        inputHtml = `<input class="result-input" data-key="${escapeHtml(p.key)}" type="number" step="${escapeHtml(step)}" value="${escapeHtml(val)}" placeholder="—" />`;
      }
      return `
        <tr class="res-row ${flag==='H'?'row-high':(flag==='L'?'row-low':'')}" data-row-key="${escapeHtml(p.key)}">
          <td style="font-weight:600;color:#2B302E;">${escapeHtml(p.name)}</td>
          <td>${inputHtml}</td>
          <td style="direction:ltr;text-align:right;color:#6A716E;">${escapeHtml(p.unit || '—')}</td>
          <td style="color:#5B8A8B;font-size:12.5px;">${escapeHtml(p.ref || '—')}</td>
          <td class="flag-cell"><span class="flag ${flagCls}" data-flag-for="${escapeHtml(p.key)}">${flagTxt}</span></td>
        </tr>`;
    }).join('') : `
        <tr><td colspan="5" class="empty-row">لا يوجد تعريف معاملات لهذا التحليل. يمكنك كتابة ملخص النتيجة أدناه.</td></tr>
    `;

    const body = `
      <div class="sample-summary compact">
        <div class="sample-summary-grid">
          <div class="ss-item"><span class="ss-k">رقم العينة</span><span class="ss-v" style="direction:ltr;text-align:right;">${escapeHtml(s.id)}</span></div>
          <div class="ss-item"><span class="ss-k">المريض</span><span class="ss-v">${escapeHtml(s.patient)} <span style="color:#7A827F;font-weight:500;">(${escapeHtml(s.gender || '—')}${s.age ? ' / ' + escapeHtml(s.age) + ' سنة' : ''})</span></span></div>
          <div class="ss-item"><span class="ss-k">التحليل</span><span class="ss-v">${escapeHtml(s.test)}</span></div>
          <div class="ss-item"><span class="ss-k">التاريخ</span><span class="ss-v">${escapeHtml(formatDateAr(s.date))} - ${escapeHtml(formatTimeISO(s.time))}</span></div>
        </div>
      </div>

      <div class="edit-topbar">
        <div class="field" style="margin:0;min-width:220px;">
          <label class="label" for="editStatus">حالة التحليل</label>
          <select class="input" id="editStatus">
            <option value="pending" ${s.status==='pending'?'selected':''}>قيد الفحص</option>
            <option value="review" ${s.status==='review'?'selected':''}>بانتظار المراجعة</option>
            <option value="done" ${s.status==='done'?'selected':''}>مكتمل</option>
          </select>
        </div>
        <div class="edit-hint">
          <svg viewBox="0 0 24 24" fill="none" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
          <span>أدخل النتائج وسيتم تمييز القيم المرتفعة/المنخفضة تلقائيًا.</span>
        </div>
      </div>

      <div class="table-wrap" style="margin-top:14px;">
        <table class="data-table mini-table results-table entry-table">
          <thead><tr>
            <th style="min-width:220px;">الاختبار (Test)</th>
            <th style="min-width:140px;">النتيجة (Result)</th>
            <th>الوحدة</th>
            <th style="min-width:160px;">المعدل الطبيعي</th>
            <th style="min-width:100px;">الدلالة</th>
          </tr></thead>
          <tbody id="resultEntryBody">${paramRows}</tbody>
        </table>
      </div>

      <div class="field" style="margin-top:16px;">
        <label class="label" for="editNotes">ملاحظات / تعليق (يظهر في التقرير)</label>
        <textarea class="input input-textarea" id="editNotes" rows="2" placeholder="ملاحظات اختيارية...">${escapeHtml(s.notes || '')}</textarea>
      </div>

      <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;align-items:center;">
        <button class="btn-primary" type="button" id="saveResultBtn">حفظ النتيجة</button>
        <button class="btn-secondary" type="button" id="saveAndPrintBtn">حفظ وطباعة التقرير</button>
        <button class="btn-ghost" type="button" id="cancelResultBtn">إلغاء</button>
      </div>
      <div id="editResultMsg" class="form-msg" aria-live="polite"></div>
    `;
    openInfoModal('إدخال نتائج التحليل', 'أدخل قيم النتائج لكل مكوّن من مكونات التحليل.', body, true);

    // bind live flag computation
    setTimeout(() => {
      const inputs = qa('.result-input', $('infoModalBody'));
      function updateFlagForInput(inp) {
        const key = inp.getAttribute('data-key');
        if (!t) return;
        const p = t.parameters.find(x => x.key === key);
        if (!p) return;
        const val = inp.value;
        const flag = computeFlag(p, val, s.gender);
        const flagEl = q(`[data-flag-for="${CSS.escape(key)}"]`, $('infoModalBody'));
        const row = q(`[data-row-key="${CSS.escape(key)}"]`, $('infoModalBody'));
        if (flagEl) {
          flagEl.className = 'flag ' + (flag === 'H' ? 'flag-h' : (flag === 'L' ? 'flag-l' : 'flag-n'));
          flagEl.textContent = flag === 'H' ? 'مرتفع' : (flag === 'L' ? 'منخفض' : (val === '' ? '—' : 'طبيعي'));
        }
        if (row) {
          row.classList.toggle('row-high', flag === 'H');
          row.classList.toggle('row-low', flag === 'L');
        }
      }
      inputs.forEach(inp => {
        inp.addEventListener('input', () => updateFlagForInput(inp));
        inp.addEventListener('change', () => updateFlagForInput(inp));
      });

      async function collectAndSave(doPrint) {
        const status = $('editStatus').value;
        const notes = $('editNotes').value.trim();
        // collect values
        const values = {};
        inputs.forEach(inp => { values[inp.getAttribute('data-key')] = inp.value; });
        const newResults = t ? t.parameters.map(p => {
          const raw = values[p.key] !== undefined ? values[p.key] : '';
          return { key: p.key, name: p.name, value: raw, unit: p.unit || '', ref: p.ref || '', flag: computeFlag(p, raw, s.gender) };
        }) : (s.results || []);

        const anyEntered = newResults.some(r => r.value !== '' && r.value !== null && r.value !== undefined);
        if (status === 'done' && !anyEntered) {
          const msg = $('editResultMsg');
          msg.textContent = 'يرجى إدخال نتيجة واحدة على الأقل قبل تعيين الحالة كمكتمل.';
          msg.className = 'form-msg show error';
          return;
        }
        const payload = {
          status: status,
          notes: notes,
          results: newResults,
          resultText: buildResultSummary({ results: newResults }),
          testCode: t ? t.code : (s.testCode || 'CUSTOM'),
          test: t ? t.name : s.test
        };
        const actionButtons = [$('saveResultBtn'), $('saveAndPrintBtn')].filter(Boolean);
        actionButtons.forEach(b => { b.disabled = true; });
        try {
          const res = await apiCall('/api/samples/' + encodeURIComponent(s.id), { method: 'PATCH', body: payload });
          Object.assign(s, res.sample);
          lastRevision = res.revision;
        } catch (err) {
          const msg = $('editResultMsg');
          if (msg) { msg.textContent = err.message; msg.className = 'form-msg show error'; }
          actionButtons.forEach(b => { b.disabled = false; });
          return;
        }
        closeInfoModal();
        renderAll();
        toast('تم حفظ نتيجة العينة ' + s.id + ' بنجاح.');
        const abnormal = newResults.filter(r => r.flag === 'H' || r.flag === 'L');
        if (abnormal.length > 0) {
          toast('تنبيه: ' + abnormal.length + ' نتيجة خارج المعدل الطبيعي — راجع التقرير.', 'warn');
        }
        if (doPrint) {
          if (s.status !== 'done') {
            toast('تم الحفظ. لا يمكن الطباعة قبل اكتمال الحالة.', 'warn');
          } else if (!s.reportId) {
            toast('تم الحفظ. لا يمكن طباعة تقرير لهذه العينة.', 'warn');
          } else {
            const linked = (db.reports || []).find(r => Number(r.id) === Number(s.reportId));
            if (!linked || !['Final', 'Delivered'].includes(linked.status)) {
              toast('التقرير بانتظار اعتماد الأدمن (Final) قبل الطباعة.', 'warn');
            } else {
              setTimeout(() => printReport(s.reportId), 250);
            }
          }
        }
      }

      const saveBtn = $('saveResultBtn');
      const savePrintBtn = $('saveAndPrintBtn');
      const cancelBtn = $('cancelResultBtn');
      if (saveBtn) saveBtn.addEventListener('click', () => collectAndSave(false));
      if (savePrintBtn) savePrintBtn.addEventListener('click', () => collectAndSave(true));
      if (cancelBtn) cancelBtn.addEventListener('click', closeInfoModal);
    }, 0);
  }

  function englishDoctor(name) {
    const value = String(name || '');
    if (/[A-Za-z]/.test(value)) return value;
    return 'Dr. Essam Sakr';
  }

  function printableReport(report) {
    if (!report || !report.snapshot) return report;
    return Object.assign({}, report, report.snapshot, {
      id: report.id,
      status: report.status,
      print_count: report.print_count,
      first_printed_at: report.first_printed_at
    });
  }

  async function buildReportHtml(source, live) {
    const report = source || {};
    const tests = Array.isArray(report.tests) ? report.tests : ((live && live.tests) || []);
    const meta = db.meta || {};
    let qrHtml = '';
    if (live && live.id) {
      try {
        const qr = await apiCall('/api/reports/' + live.id + '/qr');
        qrHtml = `<img src="${qr.dataUrl}" alt="Verification QR" class="print-qr-img" /><div class="print-qr-caption">Scan to verify report details</div>`;
      } catch (e) { qrHtml = '<div class="print-qr-caption">QR unavailable</div>'; }
    }
    const testSections = tests.map(t => {
      const code = String(t.code || '').trim();
      const rows = (t.results || []).map(r => {
        const rawVal = (r.value === '' || r.value == null) ? '—' : r.value;
        return `
          <tr class="${r.flag === 'H' ? 'print-row-high' : (r.flag === 'L' ? 'print-row-low' : '')}">
            <td>${escapeHtml(englishParamName(code, r.key, r.name))}</td>
            <td class="print-val">${escapeHtml(englishValue(rawVal))}</td>
            <td>${escapeHtml(r.unit || '—')}</td>
            <td>${escapeHtml(englishRef(r.ref) || '—')}</td>
            <td>${englishFlag(r.flag)}</td>
          </tr>`;
      }).join('') || `<tr><td colspan="5">No structured results entered.</td></tr>`;
      const summary = String(t.result_text || '').trim();
      const showSummary = summary && /[A-Za-z]/.test(summary);
      return `
        <div class="print-test-block">
          <h3 class="print-section-title">${escapeHtml(englishTestName(code, t.name))} <span class="print-test-code">(${escapeHtml(code)})</span></h3>
          <table class="print-table">
            <thead><tr><th>Test</th><th>Result</th><th>Unit</th><th>Reference Range</th><th>Flag</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          ${showSummary ? `<p class="print-notes">${escapeHtml(summary)}</p>` : ''}
        </div>`;
    }).join('') || '<p class="print-notes">No tests attached to this report.</p>';

    const delivery = report.first_printed_at || (live && live.first_printed_at) || null;
    return `
      <div class="print-report" dir="ltr">
        <div class="print-header">
          <div class="print-brand">
            <div class="print-logo"><span>SL</span></div>
            <div>
              <h1 class="print-brand-name">Saqr Lab</h1>
              <div class="print-brand-sub">Medical Laboratory — ${escapeHtml(meta.labName || 'Saqr Lab')}</div>
              <div class="print-brand-sub">Supervised by ${escapeHtml(englishDoctor(meta.doctor))}</div>
            </div>
          </div>
          <div class="print-doc-meta">
            <p class="print-doc-title">MEDICAL TEST REPORT</p>
            <div class="print-meta"><strong>Report No:</strong> ${escapeHtml(report.report_number || '—')}</div>
            <div class="print-meta"><strong>Status:</strong> ${escapeHtml(report.status || (live && live.status) || '—')}</div>
            <div class="print-meta"><strong>Print Count:</strong> ${escapeHtml((live && live.print_count) || (report.print_count) || 0)}</div>
          </div>
        </div>

        <table class="print-info-table">
          <tbody>
            <tr><th>Patient Name</th><td>${escapeHtml(report.patient || '—')}</td><th>Age</th><td>${escapeHtml(report.age == null ? '—' : report.age)}</td></tr>
            <tr><th>Gender</th><td>${escapeHtml(englishValue(report.gender) || '—')}</td><th>File Number</th><td>${escapeHtml(report.file_number || '—')}</td></tr>
            <tr><th>Referring Doctor</th><td>${escapeHtml(report.doctor_name || '—')}</td><th>Sample Date</th><td>${escapeHtml(report.date || '—')} ${escapeHtml(report.time || '')}</td></tr>
            <tr><th>First Print Date / Delivery Date</th><td colspan="3">${escapeHtml(formatDeliveryDate(delivery))}</td></tr>
          </tbody>
        </table>

        ${testSections}

        ${report.notes ? `<p class="print-notes"><strong>Notes:</strong> ${escapeHtml(report.notes)}</p>` : ''}

        <div class="print-bottom">
          <div class="print-signatures">
            <div class="print-sign"><div class="print-sign-line">Lab Technician Signature</div></div>
            <div class="print-sign"><div class="print-sign-line">Doctor Signature</div></div>
            <div class="print-sign"><div class="print-sign-line">Clinic Stamp</div></div>
          </div>
          <div class="print-qr">${qrHtml}</div>
        </div>

        <div class="print-note">This report was issued by Saqr Lab information system. Reference ranges are general and may vary by method. Please consult the referring doctor for interpretation.</div>
      </div>`;
  }

  function updateLocalReport(report) {
    if (!report) return;
    const idx = (db.reports || []).findIndex(r => Number(r.id) === Number(report.id));
    if (idx >= 0) db.reports[idx] = report;
    else db.reports.unshift(report);
  }

  async function printReport(id) {
    try {
      const res = await apiCall('/api/reports/' + encodeURIComponent(id) + '/print', { method: 'POST', body: {} });
      updateLocalReport(res.report);
      lastRevision = res.revision;
      renderAll();
      const html = await buildReportHtml(printableReport(res.report), res.report);
      $('printArea').innerHTML = html;
      window.print();
      toast('تم تسجيل الطباعة. رقم التقرير: ' + res.report.report_number);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  let previewReportId = null;
  async function openReportPreview(id) {
    const report = (db.reports || []).find(r => Number(r.id) === Number(id));
    if (!report) { toast('لم يتم العثور على التقرير.', 'error'); return; }
    previewReportId = report.id;
    const html = await buildReportHtml(printableReport(report), report);
    $('reportPreviewBody').innerHTML = html;
    $('reportModalSub').textContent = report.report_number + ' — ' + report.status;
    $('reportModal').classList.add('show');
    $('reportModal').setAttribute('aria-hidden', 'false');
  }
  function closeReportPreview() {
    $('reportModal').classList.remove('show');
    $('reportModal').setAttribute('aria-hidden', 'true');
    previewReportId = null;
  }

  function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function reportRowsForExport(report) {
    const rows = [];
    (report.tests || []).forEach(t => {
      (t.results || []).forEach(r => {
        rows.push([
          report.report_number, report.patient, report.file_number, report.doctor_name,
          report.date, report.first_printed_at || '', englishTestName(t.code, t.name), t.code,
          englishParamName(t.code, r.key, r.name), englishValue(r.value), r.unit, englishRef(r.ref), r.flag || ''
        ]);
      });
    });
    return rows;
  }

  function csvFromRows(header, rows) {
    const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    return '\uFEFF' + [header.map(esc).join(',')].concat(rows.map(r => r.map(esc).join(','))).join('\r\n');
  }

  async function exportReportExcel(id) {
    try {
      const res = await apiCall('/api/reports/' + encodeURIComponent(id));
      const report = res.report;
      const header = ['Report No','Patient','File No','Doctor','Date','Delivery Date','Test','Code','Parameter','Result','Unit','Reference','Flag'];
      downloadFile(csvFromRows(header, reportRowsForExport(report)), report.report_number + '.csv', 'text/csv;charset=utf-8;');
      toast('تم تصدير التقرير إلى Excel (CSV).');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function exportReportWord(id) {
    try {
      const res = await apiCall('/api/reports/' + encodeURIComponent(id));
      const report = res.report;
      const printable = printableReport(report);
      const html = await buildReportHtml(printable, report);
      const doc = `<!doctype html><html dir="ltr"><head><meta charset="utf-8"><title>${escapeHtml(report.report_number)}</title>
        <style>body{font-family:Arial}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px;text-align:left}</style></head>
        <body>${html.replace(/<img[^>]+>/g, '[QR code available in the printed report]')}</body></html>`;
      downloadFile(doc, report.report_number + '.doc', 'application/msword;charset=utf-8;');
      toast('تم تصدير التقرير إلى Word.');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function exportPrintLogs() {
    try {
      const res = await apiCall('/api/admin/print-logs');
      const header = ['Log ID','Report ID','Report No','Printed At','User ID','Username','User Name'];
      const rows = (res.logs || []).map(l => [l.id, l.report_id, l.report_number, l.printed_at, l.user_id || '', l.username || '', l.user_name || '']);
      downloadFile(csvFromRows(header, rows), 'saqr-lab-print-logs-' + todayISO() + '.csv', 'text/csv;charset=utf-8;');
      toast('تم تصدير سجل الطباعة.');
    } catch (e) { toast(e.message, 'error'); }
  }

  function exportFilteredReports() {
    const header = ['Report No','Patient','File No','Doctor','Status','Print Count','Delivery Date','Tests'];
    const rows = adminFilteredReports.map(r => [
      r.report_number, r.patient, r.file_number, r.doctor_name, r.status,
      r.print_count, r.delivery_date || '', (r.tests || []).map(t => t.name).join(' | ')
    ]);
    downloadFile(csvFromRows(header, rows), 'saqr-lab-reports-filtered-' + todayISO() + '.csv', 'text/csv;charset=utf-8;');
    toast('تم تصدير التقارير المفلترة.');
  }

  function exportInvoicesCSV() {
    const rows = db.samples.slice().sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time));
    const header = ['رقم الفاتورة','رقم العينة','اسم المريض','التحليل','المبلغ','التاريخ','الوقت','الحالة'];
    const lines = [header.join(',')];
    rows.forEach(s => {
      const invNo = 'INV-' + s.id.replace('LAB-','');
      const vals = [invNo, s.id, s.patient, s.test, s.price, s.date, s.time, s.status];
      lines.push(vals.map(v => '"' + String(v ?? '').replace(/"/g,'""') + '"').join(','));
    });
    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'saqr-lab-invoices-' + todayISO() + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('تم تصدير الفواتير بنجاح.');
  }

  async function backupNow() {
    try {
      const payload = await apiCall('/api/admin/backup', { method: 'POST' });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'saqr-lab-backup-' + todayISO() + '.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      db.meta.lastBackup = payload.exportedAt;
      renderSettingsUsers();
      showFormMsg('backupMsg', 'تم إنشاء النسخة الاحتياطية وتنزيلها بنجاح.', 'success');
      toast('تم إنشاء النسخة الاحتياطية.');
    } catch (e) {
      showFormMsg('backupMsg', e.message, 'error');
      toast(e.message, 'error');
    }
  }

  function restoreBackup() {
    const input = $('restoreBackupFile');
    if (input) input.click();
  }

  async function handleRestoreFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const samples = Array.isArray(parsed.samples) ? parsed.samples
        : (parsed.data && Array.isArray(parsed.data.samples) ? parsed.data.samples : null);
      if (!samples) throw new Error('الملف لا يحتوي على بيانات عينات صالحة.');
      if (!confirm('سيتم إضافة ' + samples.length + ' عينة من الملف إلى السيرفر (بدون حذف الموجود). هل تريد المتابعة؟')) return;
      const res = await apiCall('/api/admin/import', { method: 'POST', body: { samples: samples } });
      const state = res.state || null;
      if (state) {
        db = { meta: state.meta || {}, samples: state.samples || [], reports: [], catalog: [], doctors: [] };
        lastRevision = state.revision;
        try { await fetchExtras(); } catch (e) { /* ignore */ }
      }
      renderAll();
      showFormMsg('backupMsg', 'تمت استعادة ' + (res.inserted || 0) + ' عينة من النسخة الاحتياطية بنجاح.', 'success');
      toast('تمت استعادة النسخة الاحتياطية.');
    } catch (e) {
      showFormMsg('backupMsg', e.message, 'error');
      toast(e.message, 'error');
    } finally {
      const input = $('restoreBackupFile');
      if (input) input.value = '';
    }
  }

  async function resetDemoData() {
    if (!confirm('هل أنت متأكد من إعادة ضبط البيانات التجريبية؟ سيتم حذف العينات الحالية على السيرفر واستبدالها بالبيانات التجريبية.')) return;
    try {
      const state = await apiCall('/api/admin/reset', { method: 'POST' });
      db = { meta: state.meta || {}, samples: state.samples || [], reports: [], catalog: [], doctors: [] };
      lastRevision = state.revision;
      try { await fetchExtras(); } catch (e) { /* ignore */ }
      setSyncStatus(true);
      renderAll();
      showFormMsg('backupMsg', 'تمت إعادة ضبط البيانات التجريبية بنجاح.', 'success');
      toast('تمت إعادة ضبط البيانات.');
    } catch (e) {
      showFormMsg('backupMsg', e.message, 'error');
      toast(e.message, 'error');
    }
  }

  // -------------------- V3: PATIENT SEARCH / ADMIN / EXPORTS --------------------
  function fillDoctorLists() {
    const dl = $('doctorList');
    if (dl) dl.innerHTML = (db.doctors || []).map(d => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.specialty || '')}</option>`).join('');
    const chips = $('doctorListAdmin');
    if (chips && currentUser && currentUser.role === 'admin') {
      chips.innerHTML = (db.doctors || []).map(d => `<span class="doctor-chip">${escapeHtml(d.name)}${d.specialty ? ` <small>${escapeHtml(d.specialty)}</small>` : ''}</span>`).join('') || '<span class="muted-text">لا يوجد أطباء مسجلون.</span>';
    }
  }

  function renderAdminCatalog() {
    const tbody = $('adminCatalogBody');
    if (!tbody) return;
    if (!currentUser || currentUser.role !== 'admin') { tbody.innerHTML = ''; return; }
    const qv = ($('adminCatalogSearch') ? $('adminCatalogSearch').value : '').trim().toLowerCase();
    let rows = getAllCatalog().slice();
    if (qv) rows = rows.filter(t => (t.code + ' ' + t.name + ' ' + t.group).toLowerCase().includes(qv));
    tbody.innerHTML = rows.slice(0, 60).map(t => `
      <tr>
        <td><span class="cell-id" style="direction:ltr;">${escapeHtml(t.code)}</span></td>
        <td>${escapeHtml(t.name)}</td>
        <td>${escapeHtml(t.group || '—')}</td>
        <td class="money-cell">${Number(t.price || 0).toLocaleString('ar-EG')}</td>
        <td><span class="count-pill">${(t.parameters || []).length}</span></td>
        <td><button class="action-link" data-action="edit-catalog" data-code="${escapeHtml(t.code)}">تعديل</button></td>
      </tr>`).join('') || `<tr><td colspan="6" class="empty-row">لا توجد نتائج.</td></tr>`;
  }

  function openCatalogEditor(code) {
    const t = getTestByCode(code);
    if (!t) return;
    const body = `
      <div class="admin-form-grid">
        <div class="field"><label class="label" for="catName">اسم التحليل</label><input class="input" id="catName" value="${escapeHtml(t.name)}" /></div>
        <div class="field"><label class="label" for="catGroup">القسم</label><input class="input" id="catGroup" value="${escapeHtml(t.group || '')}" /></div>
        <div class="field"><label class="label" for="catPrice">السعر (ج.م)</label><input class="input" id="catPrice" type="number" min="0" step="1" value="${Number(t.price || 0)}" /></div>
        <div class="field"><label class="label" for="catSampleType">نوع العينة</label><input class="input" id="catSampleType" value="${escapeHtml(t.sampleType || '')}" /></div>
        <div class="field field-full"><label class="label" for="catParams">المكونات والمعدلات الطبيعية (JSON)</label>
          <textarea class="input input-textarea" id="catParams" rows="12" dir="ltr" style="text-align:left;font-family:monospace;font-size:12px;">${escapeHtml(JSON.stringify(t.parameters || [], null, 2))}</textarea>
          <div class="field-hint">كل مكون: { key, name, unit, ref, low, high, type: "number"|"text"|"select", options: [] }</div>
        </div>
      </div>
      <div id="catalogEditorMsg" class="form-msg" aria-live="polite"></div>
      <div style="display:flex;gap:10px;margin-top:14px;">
        <button class="btn-primary" type="button" id="saveCatalogBtn">حفظ في قاعدة البيانات</button>
        <button class="btn-ghost" type="button" id="cancelCatalogBtn">إلغاء</button>
      </div>`;
    openInfoModal('تعديل التحليل: ' + t.code, 'تُطبق التعديلات على جميع المستخدمين فورًا.', body, true);
    setTimeout(() => {
      $('cancelCatalogBtn').addEventListener('click', closeInfoModal);
      $('saveCatalogBtn').addEventListener('click', async () => {
        const msg = $('catalogEditorMsg');
        let parameters;
        try { parameters = JSON.parse($('catParams').value); }
        catch (e) { msg.textContent = 'صيغة JSON غير صحيحة.'; msg.className = 'form-msg show error'; return; }
        if (!Array.isArray(parameters)) {
          msg.textContent = 'يجب أن تكون المكونات مصفوفة JSON: [ ... ].';
          msg.className = 'form-msg show error';
          return;
        }
        const payload = {
          code: t.code,
          name: $('catName').value.trim(),
          group: $('catGroup').value.trim(),
          price: Number($('catPrice').value) || 0,
          sampleType: $('catSampleType').value.trim(),
          tat: t.tat || '',
          parameters
        };
        try {
          const res = await apiCall('/api/admin/catalog', { method: 'POST', body: payload });
          const idx = db.catalog.findIndex(x => x.code === t.code);
          if (idx >= 0) db.catalog[idx] = Object.assign({}, db.catalog[idx], res.test);
          else db.catalog.push(res.test);
          closeInfoModal();
          renderAll();
          showFormMsg('catalogMsg', 'تم حفظ التحليل ' + t.code + ' بنجاح.', 'success');
          toast('تم تحديث دليل التحاليل.');
        } catch (e) {
          msg.textContent = e.message; msg.className = 'form-msg show error';
        }
      });
    }, 0);
  }

  let adminReportsRequest = 0;
  let adminReportsTimer = null;
  async function renderAdminReports() {
    const tbody = $('adminReportsBody');
    if (!tbody) return;
    if (!currentUser || currentUser.role !== 'admin') { tbody.innerHTML = ''; return; }
    const params = new URLSearchParams();
    const map = {
      dateFrom: 'rfDateFrom', dateTo: 'rfDateTo', doctor: 'rfDoctor', status: 'rfStatus',
      printCountOp: 'rfPrintOp', printCount: 'rfPrintCount', sort: 'rfSort', q: 'rfQuery'
    };
    Object.keys(map).forEach(key => {
      const el = $(map[key]);
      if (el && el.value) params.set(key, el.value);
    });
    const requestId = ++adminReportsRequest;
    try {
      const res = await apiCall('/api/admin/reports?' + params.toString());
      if (requestId !== adminReportsRequest) return;
      adminFilteredReports = res.reports || [];
      tbody.innerHTML = adminFilteredReports.map(r => `
        <tr>
          <td><span class="cell-id">${escapeHtml(r.report_number)}</span></td>
          <td>${escapeHtml(r.patient)}<div class="sub-cell">${escapeHtml(r.file_number || '')}</div></td>
          <td>${escapeHtml(r.doctor_name || '—')}</td>
          <td>${reportStatusBadge(r.status)}</td>
          <td><span class="count-pill">${Number(r.print_count) || 0}</span></td>
          <td class="time-cell">${escapeHtml(formatDeliveryDate(r.first_printed_at))}</td>
          <td><button class="action-link" data-action="report-details" data-id="${r.id}">التفاصيل</button></td>
        </tr>`).join('') || `<tr><td colspan="7" class="empty-row">لا توجد تقارير مطابقة.</td></tr>`;
      $('adminReportsCount').innerHTML = `عدد التقارير المفلترة: <strong>${adminFilteredReports.length}</strong>`;
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-row">${escapeHtml(e.message)}</td></tr>`;
    }
  }

  function auditLabel(action) {
    const map = {
      report_created: 'إنشاء التقرير', report_updated: 'تعديل بيانات التقرير',
      report_printed: 'طباعة التقرير', status_changed: 'تغيير الحالة'
    };
    return map[action] || action;
  }

  function compareSnapshot(snapshot, current) {
    if (!snapshot) return '<p class="muted-text">لا توجد نسخة أصلية (لم تتم الطباعة بعد).</p>';
    const fields = ['patient', 'doctor_name', 'date', 'notes'];
    return `<table class="data-table mini-table"><thead><tr><th>الحقل</th><th>النسخة الأصلية</th><th>الحالية</th></tr></thead><tbody>${fields.map(f => {
      const a = snapshot[f] == null ? '—' : String(snapshot[f]);
      const b = current[f] == null ? '—' : String(current[f]);
      return `<tr class="${a !== b ? 'row-high' : ''}"><td>${escapeHtml(f)}</td><td>${escapeHtml(a)}</td><td>${escapeHtml(b)}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  function openReportDetails(id) {
    apiCall('/api/admin/reports/' + encodeURIComponent(id)).then(data => {
      const r = data.report;
      const statusButtons = ['Draft', 'Final', 'Delivered', 'Cancelled'].map(s =>
        `<button class="btn-secondary btn-sm" type="button" data-action="set-status" data-id="${r.id}" data-status="${s}" ${r.status === s ? 'disabled' : ''}>${s}</button>`).join('');
      const printRows = (data.printLogs || []).map(l => `
        <tr><td>${escapeHtml(l.report_number)}</td><td>${escapeHtml(formatDeliveryDate(l.printed_at))}</td><td>${escapeHtml(l.username || '—')}</td><td>${escapeHtml(l.user_name || '—')}</td></tr>`).join('') || `<tr><td colspan="4" class="empty-row">لا توجد عمليات طباعة.</td></tr>`;
      const auditRows = (data.auditLogs || []).map(a => `
        <tr><td>${escapeHtml(auditLabel(a.action))}</td><td>${escapeHtml(a.username || '—')}</td><td>${escapeHtml(formatDeliveryDate(a.created_at))}</td><td>${escapeHtml(JSON.stringify(a.details || {}))}</td></tr>`).join('') || `<tr><td colspan="4" class="empty-row">لا توجد تعديلات.</td></tr>`;
      const body = `
        <div class="sample-summary compact">
          <div class="sample-summary-grid">
            <div class="ss-item"><span class="ss-k">Report No</span><span class="ss-v">${escapeHtml(r.report_number)}</span></div>
            <div class="ss-item"><span class="ss-k">Patient</span><span class="ss-v">${escapeHtml(r.patient)}</span></div>
            <div class="ss-item"><span class="ss-k">Doctor</span><span class="ss-v">${escapeHtml(r.doctor_name || '—')}</span></div>
            <div class="ss-item"><span class="ss-k">Status</span><span class="ss-v">${reportStatusBadge(r.status)}</span></div>
          </div>
        </div>
        <div class="detail-actions">${statusButtons}</div>
        <h4 class="detail-heading">Print History (${(data.printLogs || []).length})</h4>
        <div class="table-wrap"><table class="data-table mini-table"><thead><tr><th>Report</th><th>Timestamp</th><th>User ID</th><th>User</th></tr></thead><tbody>${printRows}</tbody></table></div>
        <h4 class="detail-heading">Audit Log</h4>
        <div class="table-wrap"><table class="data-table mini-table"><thead><tr><th>Action</th><th>User</th><th>Time</th><th>Details</th></tr></thead><tbody>${auditRows}</tbody></table></div>
        <h4 class="detail-heading">Snapshot vs Current</h4>
        ${compareSnapshot(data.snapshot, r)}
        <div class="detail-actions">
          <button class="btn-secondary btn-sm" type="button" data-action="preview-report" data-id="${r.id}">معاينة التقرير</button>
          <button class="btn-secondary btn-sm" type="button" data-action="export-excel" data-id="${r.id}">Excel</button>
        </div>`;
      openInfoModal('تفاصيل التقرير — ' + r.report_number, 'سجلات الطباعة والتعديلات متاحة للأدمن فقط.', body, true);
    }).catch(e => toast(e.message, 'error'));
  }

  async function setReportStatusAdmin(id, status) {
    try {
      const res = await apiCall('/api/admin/reports/' + encodeURIComponent(id) + '/status', { method: 'POST', body: { status } });
      updateLocalReport(res.report);
      toast('تم تحديث حالة التقرير إلى ' + status + '.');
      closeInfoModal();
      renderAll();
      if ($('page-settings').classList.contains('active')) renderAdminReports();
    } catch (e) { toast(e.message, 'error'); }
  }

  function bindPatientSearch() {
    const input = $('pName');
    const box = $('patientSuggestions');
    if (!input || !box) return;
    input.addEventListener('input', () => {
      clearTimeout(patientSearchTimer);
      if (selectedExistingPatient) {
        selectedExistingPatient = null;
        const file = $('pFile');
        if (file) { file.value = ''; file.readOnly = false; file.classList.remove('input-readonly'); }
        renderExistingPatientBar();
      }
      const q = input.value.trim();
      if (q.length < 2) { box.innerHTML = ''; box.classList.remove('show'); return; }
      patientSearchTimer = setTimeout(async () => {
        try {
          const res = await apiCall('/api/patients/search?q=' + encodeURIComponent(q));
          const items = res.patients || [];
          if (items.length === 0) { box.innerHTML = ''; box.classList.remove('show'); return; }
          box.innerHTML = items.map(p => `
            <button type="button" class="patient-suggestion" data-patient="${escapeHtml(JSON.stringify(p))}">
              <span class="sr-name">${escapeHtml(p.patient)}</span>
              <span class="sr-meta">${escapeHtml(p.file_number || '—')} • ${escapeHtml(p.phone || '—')} • ${escapeHtml(p.report_number || '')}</span>
            </button>`).join('');
          box.classList.add('show');
        } catch (e) { box.classList.remove('show'); }
      }, 220);
    });
    box.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-patient]');
      if (!btn) return;
      try { applyPatientSuggestion(JSON.parse(btn.getAttribute('data-patient'))); } catch (err) { /* ignore */ }
      box.classList.remove('show');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.patient-search-field')) box.classList.remove('show');
    });
  }

  function renderExistingPatientBar() {
    const bar = $('existingPatientBar');
    const msg = $('existingPatientMsg');
    const fileHint = $('pFileHint');
    const fileInput = $('pFile');
    if (!bar || !msg) return;
    if (selectedExistingPatient) {
      const hasFile = !!selectedExistingPatient.file_number;
      bar.style.display = '';
      if (hasFile) {
        msg.textContent = 'مريض سابق: ' + (selectedExistingPatient.patient || '') + ' — سيتم حفظ التحاليل الجديدة تحت نفس رقم الملف (' + selectedExistingPatient.file_number + ') مع تقرير جديد. يمكنك تغيير الطبيب وإضافة التحاليل.';
        if (fileHint) fileHint.textContent = 'تم اختيار مريض سابق؛ رقم الملف ثابت ولا يتغير.';
        if (fileInput) { fileInput.readOnly = true; fileInput.classList.add('input-readonly'); }
      } else {
        msg.textContent = 'مريض سابق: ' + (selectedExistingPatient.patient || '') + ' — سيتم إضافة التحاليل الجديدة كتقرير جديد لهذا المريض (وسيُستخدم/يُنشأ رقم ملف موحّد تلقائيًا).';
        if (fileHint) fileHint.textContent = 'مريض سابق بدون رقم ملف مسجّل؛ سيتم توحيد رقم الملف تلقائيًا عند الحفظ.';
        if (fileInput) { fileInput.readOnly = false; fileInput.classList.remove('input-readonly'); }
      }
    } else {
      bar.style.display = 'none';
      msg.textContent = '';
      if (fileHint) fileHint.textContent = 'للمريض الجديد يُنشأ تلقائيًا. عند اختيار مريض سابق يتم الحفاظ على نفس رقم الملف.';
      if (fileInput) { fileInput.readOnly = false; fileInput.classList.remove('input-readonly'); }
    }
  }

  function clearSelectedPatient() {
    selectedExistingPatient = null;
    const file = $('pFile');
    if (file) { file.value = ''; file.readOnly = false; file.classList.remove('input-readonly'); }
    renderExistingPatientBar();
  }

  function applyPatientSuggestion(p) {
    if (!p) return;
    selectedExistingPatient = p;
    $('pName').value = p.patient || '';
    $('pPhone').value = p.phone || '';
    $('pAge').value = p.age == null ? '' : p.age;
    $('pGender').value = p.gender === 'أنثى' ? 'أنثى' : 'ذكر';
    $('pFile').value = p.file_number || '';
    $('pDoctor').value = p.doctor_name || '';
    renderExistingPatientBar();
    toast('تم تحميل بيانات المريض: ' + p.patient + ' (سيتم حفظ التحاليل الجديدة تحت نفس الملف)');
  }

  function addTestRow(code, price) {
    const container = $('extraTests');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'extra-test-row';
    row.innerHTML = `
      <select class="input extra-test-code" aria-label="تحليل إضافي"></select>
      <input class="input extra-test-price" type="number" min="0" step="1" placeholder="السعر" value="${Number(price) || 0}" />
      <button class="btn-ghost btn-sm" type="button" data-action="remove-test">×</button>`;
    container.appendChild(row);
    fillTestSelect(row.querySelector('.extra-test-code'), 'اختر تحليلًا إضافيًا...');
    if (code) row.querySelector('.extra-test-code').value = code;
    row.querySelector('.extra-test-code').addEventListener('change', (e) => {
      const t = getTestByCode(e.target.value);
      if (t) row.querySelector('.extra-test-price').value = t.price;
    });
  }

  function clearExtraTests() {
    const container = $('extraTests');
    if (container) container.innerHTML = '';
  }

  function collectFormTests() {
    const tests = [];
    const first = $('pTest') ? $('pTest').value : '';
    if (first) {
      const t = getTestByCode(first);
      tests.push({ code: first, name: t ? t.name : first, price: Number($('pPrice').value) || (t ? t.price : 0) });
    }
    qa('.extra-test-row').forEach(row => {
      const code = row.querySelector('.extra-test-code').value;
      if (!code) return;
      const t = getTestByCode(code);
      tests.push({ code, name: t ? t.name : code, price: Number(row.querySelector('.extra-test-price').value) || (t ? t.price : 0) });
    });
    return tests;
  }

  // -------------------- EVENTS --------------------
  function bindLogin() {
    const form = $('loginForm');
    const toggle = $('togglePass');
    const err = $('loginError');

    toggle.addEventListener('click', () => {
      const inp = $('password');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.classList.remove('show'); err.textContent = '';
      const username = $('username').value.trim();
      const password = $('password').value;
      const remember = $('rememberMe').checked;
      if (!username || !password) {
        err.textContent = 'يرجى إدخال اسم المستخدم وكلمة المرور.';
        err.classList.add('show');
        return;
      }
      const btn = $('loginBtn');
      if (btn) btn.disabled = true;
      const res = await login(username, password, remember);
      if (!res.ok) {
        err.textContent = res.msg;
        err.classList.add('show');
        if (btn) btn.disabled = false;
        return;
      }
      currentUser = res.user;
      try {
        const state = await fetchState();
        db = { meta: state.meta || {}, samples: state.samples || [], reports: [], catalog: [], doctors: [] };
        lastRevision = state.revision;
        await fetchExtras();
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.add('show');
        if (btn) btn.disabled = false;
        return;
      }
      if (btn) btn.disabled = false;
      onLoginSuccess();
    });
  }

  function onLoginSuccess() {
    showApp();
    hydrateHeader();
    applyRolePermissions();
    renderAll();
    const page = currentPage();
    navigateTo(page === 'login' ? 'dashboard' : page);
    startSync();
    setSyncStatus(true);
    toast('مرحبًا ' + currentUser.name);
  }

  function hydrateHeader() {
    const d = new Date();
    $('headerUserName').textContent = currentUser.name;
    $('headerUserRole').textContent = currentUser.roleLabel;
    $('headerAvatar').textContent = currentUser.avatar || initials(currentUser.name);
    $('headerGreg').textContent = formatGregorianLong(d);
    $('headerHijri').textContent = formatHijri(d);
  }

  function bindApp() {
    // nav
    qa('.nav-item[data-page]').forEach(li => {
      const a = li.querySelector('a');
      a.addEventListener('click', (e) => { e.preventDefault(); navigateTo(li.getAttribute('data-page')); });
    });
    $('logoutBtn').addEventListener('click', logout);

    // quick actions
    qa('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => {
        const page = btn.getAttribute('data-goto');
        navigateTo(page);
        if (btn.getAttribute('data-action') === 'new-patient') {
          setTimeout(() => { const n = $('pName'); if (n) n.focus(); }, 100);
        }
      });
    });

    // dashboard filter
    $('dashFilter').addEventListener('change', () => { dashPage = 1; renderDashboardTable(); });
    $('dashShowAll').addEventListener('click', () => { $('dashFilter').value = 'all'; dashPage = 1; renderDashboardTable(); });
    $('dashPager').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-page]');
      if (!btn) return;
      const val = btn.getAttribute('data-page');
      const filter = $('dashFilter').value;
      let rows = getTodaySamples().slice();
      if (filter !== 'all') rows = rows.filter(s => s.status === filter);
      const pages = Math.max(1, Math.ceil(rows.length / DASH_PAGE_SIZE));
      if (val === 'prev' && dashPage > 1) dashPage--;
      else if (val === 'next' && dashPage < pages) dashPage++;
      else if (!isNaN(parseInt(val, 10))) dashPage = parseInt(val, 10);
      renderDashboardTable();
    });

    // global delegated actions
    document.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.getAttribute('data-action');
      const id = actionBtn.getAttribute('data-id');
      const code = actionBtn.getAttribute('data-code');
      if (action === 'change-password') openPasswordModal(actionBtn.getAttribute('data-user'), actionBtn.getAttribute('data-name'));
      else if (action === 'print-report') printReport(id);
      else if (action === 'preview-report') { closeInfoModal(); openReportPreview(id); }
      else if (action === 'report-details') openReportDetails(id);
      else if (action === 'export-word') exportReportWord(id);
      else if (action === 'export-excel') exportReportExcel(id);
      else if (action === 'edit-catalog') openCatalogEditor(code);
      else if (action === 'set-status') setReportStatusAdmin(id, actionBtn.getAttribute('data-status'));
      else if (action === 'remove-test') actionBtn.closest('.extra-test-row').remove();
      else if (action === 'view-sample') viewSample(id);
      else if (action === 'edit-result') openEditResult(id);
      else if (action === 'view-test') viewTestDefinition(code);
    });

    // patient form
    $('patientForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormMsg('patientFormMsg');
      const name = $('pName').value.trim();
      const phone = $('pPhone').value.trim();
      const fileNumber = $('pFile') ? $('pFile').value.trim() : '';
      const age = $('pAge').value ? parseInt($('pAge').value, 10) : null;
      const gender = $('pGender').value;
      const doctorName = $('pDoctor') ? $('pDoctor').value.trim() : '';
      const notes = $('pNotes').value.trim();
      const tests = collectFormTests();
      if (!name) { showFormMsg('patientFormMsg', 'يرجى إدخال اسم المريض.', 'error'); return; }
      if (tests.length === 0) { showFormMsg('patientFormMsg', 'يرجى اختيار تحليل واحد على الأقل.', 'error'); return; }
      const submitBtn = $('patientForm').querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiCall('/api/reports', { method: 'POST', body: {
          patient: name, phone: phone, fileNumber, age, gender, doctorName,
          time: nowTimeISO(),
          date: todayISO(),
          notes,
          tests
        } });
        updateLocalReport(res.report);
        (res.samples || []).forEach(s => db.samples.unshift(s));
        lastRevision = res.revision;
        const keptFile = (res.report && (res.report.file_number || res.report.fileNumber)) || fileNumber;
        $('patientForm').reset();
        $('pGender').value = 'ذكر';
        clearExtraTests();
        clearSelectedPatient();
        renderAll();
        showFormMsg('patientFormMsg', `تم إنشاء التقرير ${res.report.report_number} بـ ${tests.length} تحليل${keptFile ? ' (رقم الملف: ' + keptFile + ')' : ''}.`, 'success');
        toast('تم إنشاء التقرير: ' + res.report.report_number);
      } catch (err) {
        showFormMsg('patientFormMsg', err.message, 'error');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    // auto-fill price when test selected
    $('pTest').addEventListener('change', () => {
      const code = $('pTest').value;
      const t = getTestByCode(code);
      if (t) { $('pPrice').value = t.price; }
    });

    // search modal
    $('quickSearchBtn').addEventListener('click', openSearchModal);
    $('closeSearchModal').addEventListener('click', closeSearchModal);
    $('searchModal').addEventListener('click', (e) => { if (e.target === $('searchModal')) closeSearchModal(); });
    $('globalSearchInput').addEventListener('input', (e) => {
      const qv = e.target.value.trim().toLowerCase();
      const box = $('globalSearchResults');
      if (!qv) { box.innerHTML = '<div class="search-empty">اكتب رقم العينة أو اسم المريض لعرض النتائج.</div>'; return; }
      const rows = db.samples.filter(s => (s.id + ' ' + s.patient + ' ' + s.test).toLowerCase().includes(qv)).slice(0, 8);
      if (rows.length === 0) { box.innerHTML = '<div class="search-empty">لا توجد نتائج مطابقة.</div>'; return; }
      box.innerHTML = rows.map(s => `
        <div class="search-result-item">
          <div>
            <span class="sr-id">${escapeHtml(s.id)}</span>
            <span class="sr-name">${escapeHtml(s.patient)}</span>
            <div class="sr-meta">${escapeHtml(s.test)} • ${escapeHtml(formatTimeISO(s.time))}</div>
          </div>
          <div class="sr-status">
            ${statusBadge(s.status)}
            <div style="margin-top:8px;text-align:left;">
              <button class="action-link muted" data-action="view-sample" data-id="${escapeHtml(s.id)}" style="padding:0;">عرض</button>
            </div>
          </div>
        </div>
      `).join('');
    });

    // info modal
    $('closeInfoModal').addEventListener('click', closeInfoModal);
    $('infoModalOk').addEventListener('click', closeInfoModal);
    $('infoModal').addEventListener('click', (e) => { if (e.target === $('infoModal')) closeInfoModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSearchModal(); closeInfoModal(); } });

    // searches
    $('resultsSearch').addEventListener('input', renderResultsPage);
    $('reportsSearch').addEventListener('input', renderReportsPage);
    $('catalogSearch').addEventListener('input', renderCatalogPage);
    const cg = $('catalogGroup');
    if (cg) cg.addEventListener('change', renderCatalogPage);

    // V3 bindings
    bindPatientSearch();
    if ($('addTestBtn')) $('addTestBtn').addEventListener('click', () => addTestRow());
    const clearSel = $('clearSelectedPatientBtn');
    if (clearSel) clearSel.addEventListener('click', clearSelectedPatient);
    const patientForm = $('patientForm');
    if (patientForm) patientForm.addEventListener('reset', () => setTimeout(clearSelectedPatient, 0));
    if ($('addDoctorBtn')) $('addDoctorBtn').addEventListener('click', async () => {
      const name = $('doctorNameAdmin').value.trim();
      if (!name) { showFormMsg('doctorMsg', 'يرجى إدخال اسم الطبيب.', 'error'); return; }
      try {
        await apiCall('/api/admin/doctors', { method: 'POST', body: { name, specialty: $('doctorSpecialtyAdmin').value.trim() } });
        const docs = await apiCall('/api/doctors');
        db.doctors = docs.doctors || [];
        $('doctorNameAdmin').value = ''; $('doctorSpecialtyAdmin').value = '';
        fillDoctorLists();
        showFormMsg('doctorMsg', 'تمت إضافة الطبيب.', 'success');
      } catch (e) { showFormMsg('doctorMsg', e.message, 'error'); }
    });
    if ($('adminCatalogSearch')) $('adminCatalogSearch').addEventListener('input', renderAdminCatalog);
    ['rfDateFrom', 'rfDateTo', 'rfDoctor', 'rfStatus', 'rfPrintOp', 'rfPrintCount', 'rfSort', 'rfQuery'].forEach(id => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => { clearTimeout(adminReportsTimer); adminReportsTimer = setTimeout(renderAdminReports, 250); });
      el.addEventListener('change', renderAdminReports);
    });
    if ($('exportPrintLogsBtn')) $('exportPrintLogsBtn').addEventListener('click', exportPrintLogs);
    if ($('exportFilteredReportsBtn')) $('exportFilteredReportsBtn').addEventListener('click', exportFilteredReports);
    if ($('closeReportModal')) $('closeReportModal').addEventListener('click', closeReportPreview);
    if ($('closeReportModalBtn')) $('closeReportModalBtn').addEventListener('click', closeReportPreview);
    if ($('reportModal')) $('reportModal').addEventListener('click', (e) => { if (e.target === $('reportModal')) closeReportPreview(); });
    if ($('previewPrintBtn')) $('previewPrintBtn').addEventListener('click', () => { if (previewReportId) { closeReportPreview(); printReport(previewReportId); } });
    if ($('previewExportWordBtn')) $('previewExportWordBtn').addEventListener('click', () => { if (previewReportId) exportReportWord(previewReportId); });
    if ($('previewExportExcelBtn')) $('previewExportExcelBtn').addEventListener('click', () => { if (previewReportId) exportReportExcel(previewReportId); });

    // invoices / backup
    $('exportInvoicesBtn').addEventListener('click', exportInvoicesCSV);
    $('backupNowBtn').addEventListener('click', backupNow);
    $('resetDemoBtn').addEventListener('click', resetDemoData);
    $('restoreBackupBtn').addEventListener('click', restoreBackup);
    $('restoreBackupFile').addEventListener('change', (e) => {
      handleRestoreFile(e.target.files && e.target.files[0]);
    });
  }

  // -------------------- LIVE SYNC --------------------
  function setSyncStatus(online, message) {
    const text = $('syncStatus');
    const dot = $('syncDot');
    if (dot) dot.classList.toggle('offline', !online);
    if (!text) return;
    if (message) { text.textContent = message; return; }
    if (online) {
      const t = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      text.textContent = 'متصل بالسيرفر — آخر مزامنة ' + t;
    } else {
      text.textContent = 'تعذر الاتصال بالسيرفر — سيتم إعادة المحاولة';
    }
  }

  function startSync() {
    stopSync();
    syncTimer = setInterval(refreshFromServer, 7000);
    document.addEventListener('visibilitychange', onSyncVisibilityChange);
  }
  function stopSync() {
    if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
    document.removeEventListener('visibilitychange', onSyncVisibilityChange);
  }
  function onSyncVisibilityChange() {
    if (!document.hidden) refreshFromServer();
  }
  async function refreshFromServer() {
    if (!currentUser || document.hidden) return;
    if (document.querySelector('#infoModal.show, #searchModal.show')) return;
    try {
      const res = await apiCall('/api/samples');
      setSyncStatus(true);
      if (res.revision !== lastRevision) {
        lastRevision = res.revision;
        db.samples = res.samples || [];
        if (res.meta) db.meta = Object.assign({}, db.meta, res.meta);
        try { await fetchExtras(); } catch (e) { /* keep previous extras */ }
        renderAll();
      }
    } catch (e) {
      if (!e.status || e.status >= 500) setSyncStatus(false);
    }
  }

  // -------------------- INIT --------------------
  async function init() {
    bindLogin();
    bindApp();
    const remembered = localStorage.getItem(REMEMBER_KEY);
    if (remembered) { $('username').value = remembered; $('rememberMe').checked = true; }
    try {
      const me = await apiCall('/api/auth/me');
      if (!me.user) {
        showLogin();
        setSyncStatus(true, 'متصل بالسيرفر — يرجى تسجيل الدخول');
        return;
      }
      currentUser = me.user;
      const state = await fetchState();
      db = { meta: state.meta || {}, samples: state.samples || [], reports: [], catalog: [], doctors: [] };
      lastRevision = state.revision;
      await fetchExtras();
      showApp();
      hydrateHeader();
      applyRolePermissions();
      renderAll();
      const page = currentPage();
      navigateTo(page === 'login' ? 'dashboard' : page);
      startSync();
      setSyncStatus(true);
    } catch (e) {
      showLogin();
      if (e.offline || (e.status && e.status >= 500)) setSyncStatus(false);
      else setSyncStatus(true, 'متصل بالسيرفر — يرجى تسجيل الدخول');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
