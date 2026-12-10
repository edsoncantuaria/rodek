# Product

## Who it is for

Small delivery operations (a pharmacy, a bakery, a florist sharing a few couriers) where one person
dispatches from a computer and couriers work from their phones. The demo data is a fictional company,
"Rota Horizonte", in a fictional city.

## Journey

1. The owner creates an account; the business starts with the sample pickup stores.
2. They invite couriers; each one enrols on the phone with the code and gives consent.
3. A new order is typed in. The system shows the customer's 4-digit delivery code once.
4. Dispatch assigns the closest available courier.
5. The courier confirms pickup, rides (positions appear live) and confirms delivery with the code.
6. The receipt is in the history, printable and exportable.

## Getting data in and out

- In: orders and couriers are typed in the board. There is no file import or e-commerce integration.
- Out: history as CSV, the whole account as JSON, and the HTTP API in [openapi.yaml](../openapi.yaml).

## Not in the product

- No payments and no price calculation.
- No route optimisation: routes are drawn on the street grid, and ETA uses a fixed speed per vehicle.
- No address search: the destination is chosen by neighbourhood inside the fictional city.
- No store management screen: pickup stores come from the sample catalogue.
- One dispatcher user per business; there are no roles.
- No messaging with the customer. Calls use the phone's dialer.
