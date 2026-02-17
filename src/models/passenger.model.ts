import { query } from '../config/database';
import { Passenger, CreatePassengerDTO } from '../types';

export const PassengerModel = {
  async create(data: CreatePassengerDTO): Promise<Passenger> {
    const result = await query(
      `INSERT INTO passengers (name, phone, email) 
       VALUES ($1, $2, $3) 
       RETURNING *`,
      [data.name, data.phone, data.email]
    );
    return this.mapRow(result.rows[0]);
  },

  async findById(id: string): Promise<Passenger | null> {
    const result = await query('SELECT * FROM passengers WHERE id = $1', [id]);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async findByPhone(phone: string): Promise<Passenger | null> {
    const result = await query('SELECT * FROM passengers WHERE phone = $1', [phone]);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async findAll(limit = 50, offset = 0): Promise<Passenger[]> {
    const result = await query(
      'SELECT * FROM passengers ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    return result.rows.map(this.mapRow);
  },

  mapRow(row: any): Passenger {
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },
};