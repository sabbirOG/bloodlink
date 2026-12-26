// The 64 districts of Bangladesh. client/assets/js/app.js suggests the same names; a test compares the two lists.
const districts = [
  "Bagerhat", "Bandarban", "Barguna", "Barishal", "Bhola", "Bogura", "Brahmanbaria", "Chandpur",
  "Chapainawabganj", "Chattogram", "Chuadanga", "Cox's Bazar", "Cumilla", "Dhaka", "Dinajpur", "Faridpur",
  "Feni", "Gaibandha", "Gazipur", "Gopalganj", "Habiganj", "Jamalpur", "Jashore", "Jhalokathi",
  "Jhenaidah", "Joypurhat", "Khagrachhari", "Khulna", "Kishoreganj", "Kurigram", "Kushtia", "Lakshmipur",
  "Lalmonirhat", "Madaripur", "Magura", "Manikganj", "Meherpur", "Moulvibazar", "Munshiganj", "Mymensingh",
  "Naogaon", "Narail", "Narayanganj", "Narsingdi", "Natore", "Netrokona", "Nilphamari", "Noakhali",
  "Pabna", "Panchagarh", "Patuakhali", "Pirojpur", "Rajbari", "Rajshahi", "Rangamati", "Rangpur",
  "Satkhira", "Shariatpur", "Sherpur", "Sirajganj", "Sunamganj", "Sylhet", "Tangail", "Thakurgaon",
];
// Former and alternative spellings that people still use.
const alternatives = {
  barisal: "Barishal",
  bogra: "Bogura",
  chittagong: "Chattogram",
  chapainababganj: "Chapainawabganj",
  nawabganj: "Chapainawabganj",
  comilla: "Cumilla",
  coxsbazaar: "Cox's Bazar",
  coxbazar: "Cox's Bazar",
  jessore: "Jashore",
  jhalokati: "Jhalokathi",
  jhalakathi: "Jhalokathi",
  jhalakati: "Jhalokathi",
  jhenaidaha: "Jhenaidah",
  joypurhut: "Joypurhat",
  khagrachari: "Khagrachhari",
  kishorganj: "Kishoreganj",
  laxmipur: "Lakshmipur",
  lakhsmipur: "Lakshmipur",
  maulvibazar: "Moulvibazar",
  netrakona: "Netrokona",
};
const key = (v) =>
  v.toLowerCase().replace(/[^a-z]/g, "").replace(/(?:district|city|sadar|zila)$/, "");
const known = new Map([
  ...districts.map((name) => [key(name), name]),
  ...Object.entries(alternatives),
]);
/* "chittagong", "CHATTOGRAM " and "Chattogram District" all become "Chattogram". Unknown names give undefined. */
const districtName = (v) => known.get(key(v));
module.exports = { districts, alternatives, districtName };
