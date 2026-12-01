import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation, Link } from 'react-router-dom';
import CustomerLayout from '../layouts/CustomerLayout';
import { useShop } from '../context/Shop';
import { Spinner, Empty } from '../components/ui';
import Home from '../customer/Home';
import Listing from '../customer/Listing';
import ProductPage from '../customer/ProductPage';
import { CartPage, Checkout, WishlistPage } from '../customer/CartPages';
import { Login, Register, Forgot, Reset } from '../customer/Auth';
import { AccountLayout, Overview, Orders, OrderDetails, Addresses, Settings } from '../customer/Account';
import { InfoPage, Contact } from '../customer/Info';

// The admin app is a separate chunk that shoppers never download
const AdminApp = lazy(() => import('../admin/AdminApp'));

function Private({ children }) {
  const { user } = useShop(), location = useLocation();
  if (user === undefined) return <Spinner className="min-h-[60vh]" />;
  return user ? children : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}
export default function AppRoutes() {
  const guard = (el) => <Private>{el}</Private>;
  return (
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<Spinner className="min-h-screen" />}><AdminApp /></Suspense>} />
      <Route element={<CustomerLayout />}>
        <Route index element={<Home />} />
        <Route path="products" element={<Listing />} />
        <Route path="search" element={<Listing />} />
        <Route path="category/:category" element={<Listing />} />
        <Route path="category/:category/:subcategory" element={<Listing />} />
        <Route path="product/:slug" element={<ProductPage />} />
        <Route path="cart" element={guard(<CartPage />)} />
        <Route path="checkout" element={guard(<Checkout />)} />
        <Route path="wishlist" element={guard(<WishlistPage />)} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<Forgot />} />
        <Route path="reset-password" element={<Reset />} />
        <Route path="account" element={guard(<AccountLayout />)}>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetails />} />
          <Route path="orders/:id/tracking" element={<OrderDetails trackingOnly />} />
          <Route path="addresses" element={<Addresses />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="contact" element={<Contact />} />
        {['about', 'privacy', 'terms', 'returns'].map((p) => <Route key={p} path={p} element={<InfoPage page={p} />} />)}
        <Route path="*" element={<Empty title="Page not found"><Link className="btn-dark" to="/">Go to the homepage</Link></Empty>} />
      </Route>
    </Routes>
  );
}
