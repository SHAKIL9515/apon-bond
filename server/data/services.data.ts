export interface ServiceData {
  id: string;
  title: string;
  bn: string;
  category: string;
  image: string;
  description: string;
  bnDescription: string;
  price: string;
  duration: string;
  bnDuration: string;
  tag: string;
  includes: string[];
}

export const initialServices: ServiceData[] = [
  {
    id: "srv-1",
    title: "Professional Home Nursing",
    bn: "পেশাদার হোম নার্সিং",
    category: "Home Nursing",
    image: "/images/nursing.jpg",
    description:
      "Expert nursing, medication support, and everyday medical care in the comfort of home.",
    bnDescription: "নিজের বাড়িতেই পেশাদার নার্সিং, ওষুধ ব্যবস্থাপনা ও প্রতিদিনের চিকিৎসাসেবা।",
    price: "1,200",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "Most popular",
    includes: [
      "Qualified nursing support",
      "Vital signs monitoring",
      "Medication assistance",
      "Daily care updates",
    ],
  },
  {
    id: "srv-2",
    title: "Compassionate Elderly Care",
    bn: "প্রবীণদের জন্য আন্তরিক যত্ন",
    category: "Elderly Care",
    image: "/images/home-care.jpg",
    description:
      "Thoughtful companionship and personal assistance to help your loved ones live well.",
    bnDescription: "আপনার প্রিয়জনের সুন্দর জীবনযাপনে আন্তরিক সঙ্গ ও ব্যক্তিগত সহায়তা।",
    price: "900",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "Family favourite",
    includes: [
      "Personal hygiene assistance",
      "Mobility and meal support",
      "Friendly companionship",
      "Family care updates",
    ],
  },
  {
    id: "srv-3",
    title: "Baby & Mother Care",
    bn: "মা ও শিশুর যত্ন",
    category: "Baby & Mother Care",
    image: "/images/mother-baby.jpg",
    description:
      "A gentle, helping hand for new mothers and their little ones, every step of the way.",
    bnDescription: "নতুন মা ও শিশুর প্রতিটি ধাপে মমতাময় যত্ন ও প্রয়োজনীয় সহায়তা।",
    price: "1,500",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "",
    includes: [
      "Newborn care assistance",
      "Mother’s daily wellbeing",
      "Feeding support",
      "Hygiene and comfort care",
    ],
  },
  {
    id: "srv-4",
    title: "Dedicated Patient Care",
    bn: "নিবেদিত রোগীসেবা",
    category: "Patient Care",
    image: "/images/patient-care.jpg",
    description: "Attentive daily support for recovery, comfort, and peace of mind at home.",
    bnDescription: "বাড়িতে সুস্থতা, আরাম ও মানসিক প্রশান্তির জন্য প্রতিদিনের যত্ন।",
    price: "1,000",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "",
    includes: [
      "Daily living assistance",
      "Meal and mobility support",
      "Recovery companionship",
      "Family updates",
    ],
  },
  {
    id: "srv-5",
    title: "Post-operative Recovery Care",
    bn: "অপারেশন পরবর্তী সেবা",
    category: "Post-operative Care",
    image: "/images/elderly-care.jpg",
    description: "Supportive care after a hospital stay, tailored to your doctor’s recovery plan.",
    bnDescription: "হাসপাতাল থেকে ফেরার পর চিকিৎসকের পরামর্শ অনুযায়ী সুস্থতার সহায়তা।",
    price: "1,400",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "",
    includes: [
      "Recovery plan assistance",
      "Personal care support",
      "Mobility assistance",
      "Wellbeing monitoring",
    ],
  },
];
