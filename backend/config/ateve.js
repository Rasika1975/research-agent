import Ateve from "ateve";
import dotenv from "dotenv";
dotenv.config();

const ateve = new Ateve(
   {apikey:process.env.ATEVE_API_KEY}
);

export default ateve;