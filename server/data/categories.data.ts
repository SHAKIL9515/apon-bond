export interface CategoryData {
  id: string;
  name: string;
  bn: string;
  image: string;
  icon: string;
}

export const initialCategories: CategoryData[] = [
  {
    id: "cat-1",
    name: "Home Nursing",
    bn: "হোম নার্সিং",
    image: "/images/nursing.jpg",
    icon: "plus",
  },
  {
    id: "cat-2",
    name: "Patient Care",
    bn: "রোগীর যত্ন",
    image: "/images/patient-care.jpg",
    icon: "heart",
  },
  {
    id: "cat-3",
    name: "Elderly Care",
    bn: "প্রবীণদের যত্ন",
    image: "/images/elderly-care.jpg",
    icon: "shield",
  },
  {
    id: "cat-4",
    name: "Baby & Mother Care",
    bn: "মা ও শিশুর যত্ন",
    image: "/images/mother-baby.jpg",
    icon: "heart",
  },
  {
    id: "cat-5",
    name: "Post-operative Care",
    bn: "অপারেশন পরবর্তী যত্ন",
    image: "/images/home-care.jpg",
    icon: "plus",
  },
];
