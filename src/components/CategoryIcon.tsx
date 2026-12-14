import React from 'react';
import {
  Cookie,
  CupSoda,
  Droplets,
  Package,
  ShoppingBasket,
} from 'lucide-react';
import type { CategoryId } from '../types';

interface CategoryIconProps {
  category: CategoryId;
  size?: number;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ category, size = 16 }) => {
  switch (category) {
    case 'boissons':
      return <CupSoda size={size} strokeWidth={2.1} />;
    case 'alimentaire':
      return <ShoppingBasket size={size} strokeWidth={2.1} />;
    case 'snacks':
      return <Cookie size={size} strokeWidth={2.1} />;
    case 'hygiene':
      return <Droplets size={size} strokeWidth={2.1} />;
    case 'autres':
    default:
      return <Package size={size} strokeWidth={2.1} />;
  }
};
