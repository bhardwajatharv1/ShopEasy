# ShopEasy Database ER Diagram

Verified directly against [`server/schema.sql`](../server/schema.sql).

```mermaid
erDiagram
    users {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password
        TEXT role
        TEXT account_status
        TEXT store_name
        TEXT address
        DATETIME created_at
    }

    categories {
        INTEGER id PK
        TEXT name UK
        TEXT description
        TEXT image
    }

    products {
        INTEGER id PK
        INTEGER category_id FK
        INTEGER seller_id FK
        TEXT name
        TEXT description
        REAL price
        INTEGER stock
        TEXT image
        TEXT image_2
        TEXT image_3
        TEXT image_4
        TEXT video_url
        INTEGER is_top_selling
        INTEGER top_selling_order
        DATETIME created_at
    }

    carts {
        INTEGER id PK
        INTEGER user_id FK, UK
        DATETIME created_at
    }

    cart_items {
        INTEGER id PK
        INTEGER cart_id FK
        INTEGER product_id FK
        INTEGER quantity
    }

    orders {
        INTEGER id PK
        INTEGER user_id FK
        REAL total_amount
        TEXT status
        TEXT payment_method
        TEXT payment_status
        TEXT payment_provider
        TEXT provider_order_id
        TEXT provider_payment_id
        TEXT shipping_name
        TEXT shipping_phone
        TEXT shipping_street
        TEXT shipping_city
        TEXT shipping_state
        TEXT shipping_pincode
        TEXT shipping_address
        DATETIME created_at
    }

    order_items {
        INTEGER id PK
        INTEGER order_id FK
        INTEGER product_id FK
        TEXT product_name
        REAL price
        INTEGER quantity
    }

    wishlists {
        INTEGER id PK
        INTEGER user_id FK
        INTEGER product_id FK
        DATETIME created_at
    }

    reviews {
        INTEGER id PK
        INTEGER product_id FK
        INTEGER user_id FK
        INTEGER rating
        TEXT comment
        DATETIME created_at
        DATETIME updated_at
    }

    payments {
        INTEGER id PK
        INTEGER order_id FK
        INTEGER user_id FK
        TEXT provider
        TEXT provider_order_id UK
        TEXT provider_payment_id UK
        TEXT provider_signature
        REAL amount
        TEXT currency
        TEXT status
        TEXT shipping_name
        TEXT shipping_phone
        TEXT shipping_street
        TEXT shipping_city
        TEXT shipping_state
        TEXT shipping_pincode
        TEXT shipping_address
        DATETIME created_at
        DATETIME updated_at
    }

    categories ||--o{ products : contains
    users ||--o{ products : sells
    users ||--|| carts : owns
    carts ||--o{ cart_items : includes
    products ||--o{ cart_items : referenced_in
    users ||--o{ orders : places
    orders ||--o{ order_items : contains
    products ||--o{ order_items : ordered_as
    users ||--o{ wishlists : saves
    products ||--o{ wishlists : wishlisted_in
    users ||--o{ reviews : writes
    products ||--o{ reviews : receives
    users ||--o{ payments : initiates
    orders ||--o| payments : settled_by
```

## Notes on Constraints

- `cart_items` enforces `UNIQUE(cart_id, product_id)` and `quantity > 0`.
- `wishlists` enforces `UNIQUE(user_id, product_id)` with `ON DELETE CASCADE` on both `user_id` and `product_id`.
- `reviews` enforces `UNIQUE(product_id, user_id)` and `rating BETWEEN 1 AND 5` with `ON DELETE CASCADE`.
- `products.seller_id` is a nullable legacy schema column (`NULL` for platform products managed by Admins in the current three-role architecture: Guest, Customer, Admin).
- `products.image_2`, `products.image_3`, `products.image_4`, and `products.video_url` are nullable optional media columns.
- `products.is_top_selling` defaults to `0` and `products.top_selling_order` is nullable for admin-curated homepage ranking.
- `categories.image` is nullable for optional custom category imagery.
- `orders.shipping_name`, `shipping_phone`, `shipping_street`, `shipping_city`, `shipping_state`, and `shipping_pincode` are nullable for backward compatibility with pre-migration orders that only populate `shipping_address`.
