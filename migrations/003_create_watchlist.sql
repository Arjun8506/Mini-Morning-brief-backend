CREATE TABLE IF NOT EXISTS watchlist (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol VARCHAR(30) NOT NULL REFERENCES instruments(symbol),
    PRIMARY KEY (user_id, symbol)
);
