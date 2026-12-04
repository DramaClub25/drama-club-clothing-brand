export default function ShippingAnnouncement() {
  return (
    <div
      className="shipping-announcement"
      role="region"
      aria-label="Free shipping announcement"
    >
      <div className="shipping-announcement__track">
        <div className="shipping-announcement__group">
          <span>FREE SHIPPING ON ORDERS $150 OR MORE!</span>
          <span aria-hidden="true">✦</span>
          <span>FREE SHIPPING ON ORDERS $150 OR MORE!</span>
          <span aria-hidden="true">✦</span>
        </div>

        <div
          className="shipping-announcement__group"
          aria-hidden="true"
        >
          <span>FREE SHIPPING ON ORDERS $150 OR MORE!</span>
          <span>✦</span>
          <span>FREE SHIPPING ON ORDERS $150 OR MORE!</span>
          <span>✦</span>
        </div>
      </div>
    </div>
  );
}