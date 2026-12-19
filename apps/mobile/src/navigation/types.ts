import type { NavigatorScreenParams } from '@react-navigation/native';

export type CustomerTabParamList = {
  HomeTab: undefined;
  ShopTab: { categoryId?: string; search?: string } | undefined;
  CustomTab: { initialMode?: 'hamper' | 'party' } | undefined;
  CartTab: undefined;
  AccountTab: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<CustomerTabParamList>;
  ProductDetail: { slug: string };
  Checkout: undefined;
  Orders: undefined;
  TrackOrder: { orderNumber?: string } | undefined;
  Auth: { returnToCheckout?: boolean } | undefined;
  Wishlist: undefined;
};
