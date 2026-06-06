export interface Location {
  lat: number;
  lng: number;
}

export interface Driver {
  id: string;
  name: string;
  currentLocation?: Location;
}

export interface Delivery {
  id: string;
  packageId: string;
  status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'DELIVERED';
  driverId?: string;
}
