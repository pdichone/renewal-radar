"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertTriangle, RefreshCw, Search, Users, MapPin, CreditCard } from "lucide-react";

interface Client {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  state: string;
  countyName: string | null;
  carrier: string;
  planName: string;
  currentPremium: string | null;
  dangerCount: number;
  highestSeverity: number;
}

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const response = await fetch("/api/clients");
        const data = await response.json();
        setClients(data);
      } catch (error) {
        console.error("Error fetching clients:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchClients();
  }, []);

  const filteredClients = clients.filter(
    (client) =>
      !search ||
      client.name.toLowerCase().includes(search.toLowerCase()) ||
      client.planName.toLowerCase().includes(search.toLowerCase()) ||
      client.carrier.toLowerCase().includes(search.toLowerCase())
  );

  const getSeverityIndicator = (severity: number, count: number) => {
    if (count === 0) return null;

    const color =
      severity === 3
        ? "bg-red-500"
        : severity === 2
        ? "bg-orange-500"
        : "bg-yellow-500";

    return (
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${color}`} />
        <span className="text-sm text-slate-600">{count} issue{count > 1 ? "s" : ""}</span>
      </div>
    );
  };

  const getStatusBadge = (client: Client) => {
    if (client.dangerCount > 0) {
      const color =
        client.highestSeverity === 3
          ? "bg-red-100 text-red-700 border-red-200"
          : client.highestSeverity === 2
          ? "bg-orange-100 text-orange-700 border-orange-200"
          : "bg-yellow-100 text-yellow-700 border-yellow-200";
      return (
        <Badge variant="outline" className={color}>
          {client.dangerCount} issue{client.dangerCount > 1 ? "s" : ""}
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="bg-green-100 text-green-700">
        OK
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center min-h-[50vh]">
        <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Clients</h1>
        <p className="text-sm sm:text-base text-slate-600">{clients.length} clients in your book</p>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-4 sm:pt-6">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search clients, plans, or carriers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {/* Client List */}
      <Card>
        <CardHeader className="pb-3 sm:pb-6">
          <CardTitle className="text-base sm:text-lg">Client List</CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            All clients with their current plan information
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredClients.length === 0 ? (
            <div className="py-8 sm:py-12 text-center">
              <Users className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-slate-300" />
              <p className="mt-4 text-slate-600 text-sm sm:text-base">No clients found</p>
              <p className="text-xs sm:text-sm text-slate-500">
                {clients.length === 0
                  ? "Upload a CSV to add clients"
                  : "Try adjusting your search"}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="space-y-3 md:hidden">
                {filteredClients.map((client) => (
                  <div
                    key={client.id}
                    className="rounded-lg border p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm truncate">{client.name}</p>
                        {client.email && (
                          <p className="text-xs text-slate-500 truncate">{client.email}</p>
                        )}
                      </div>
                      {getStatusBadge(client)}
                    </div>

                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3 w-3 flex-shrink-0" />
                      <span className="truncate">{client.countyName}, {client.state}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Badge variant="outline" className="capitalize text-xs">
                        {client.carrier}
                      </Badge>
                      {client.currentPremium && (
                        <span className="text-xs text-slate-600 flex items-center gap-1">
                          <CreditCard className="h-3 w-3" />
                          ${parseFloat(client.currentPremium).toFixed(0)}/mo
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 truncate pt-1 border-t">
                      {client.planName}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Carrier</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Premium</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredClients.map((client) => (
                      <TableRow key={client.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{client.name}</p>
                            {client.email && (
                              <p className="text-sm text-slate-500">{client.email}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {client.countyName}, {client.state}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {client.carrier}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <p className="max-w-[200px] truncate">{client.planName}</p>
                        </TableCell>
                        <TableCell>
                          {client.currentPremium
                            ? `$${parseFloat(client.currentPremium).toFixed(2)}`
                            : "-"}
                        </TableCell>
                        <TableCell>
                          {client.dangerCount > 0 ? (
                            getSeverityIndicator(client.highestSeverity, client.dangerCount)
                          ) : (
                            <Badge variant="secondary" className="bg-green-100 text-green-700">
                              OK
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
